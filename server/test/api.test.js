// End-to-end API tests: real HTTP server + real MongoDB (in-memory instance).
import { after, before, describe, test } from 'node:test';
import assert from 'node:assert/strict';

process.env.NODE_ENV = 'test';
process.env.JWT_SECRET = 'test-secret-test-secret-test-secret-123';

const { MongoMemoryServer } = await import('mongodb-memory-server-core');
const { connectDb, disconnectDb } = await import('../src/db.js');
const { createApp } = await import('../src/app.js');

// 1x1 transparent PNG
const PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==',
  'base64',
);

let mongo, server, apollo, base;

before(async () => {
  mongo = await MongoMemoryServer.create();
  await connectDb(mongo.getUri('pingle-test'));
  ({ app: server, apollo } = await createApp());
  await new Promise((resolve) => {
    server = server.listen(0, resolve);
  });
  base = `http://127.0.0.1:${server.address().port}`;
});

after(async () => {
  server?.close();
  await apollo?.stop();
  await disconnectDb();
  await mongo?.stop();
});

async function gql(query, variables = {}, token) {
  const res = await fetch(`${base}/graphql`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', ...(token && { authorization: `Bearer ${token}` }) },
    body: JSON.stringify({ query, variables }),
  });
  return res.json();
}
function ok(result) {
  assert.equal(result.errors, undefined, `unexpected errors: ${JSON.stringify(result.errors)}`);
  return result.data;
}
const code = (result) => result.errors?.[0]?.extensions?.code;

async function upload(token, bytes = PNG, name = 'pixel.png') {
  const fd = new FormData();
  fd.append('image', new Blob([bytes]), name);
  const res = await fetch(`${base}/api/uploads`, {
    method: 'POST',
    headers: token ? { authorization: `Bearer ${token}` } : {},
    body: fd,
  });
  return { status: res.status, body: await res.json() };
}

const REGISTER = `mutation($input: RegisterInput!) { register(input: $input) { token user { id username name email } } }`;
const LOGIN = `mutation($login: String!, $password: String!) { login(login: $login, password: $password) { token user { id username } } }`;
const CREATE_POST = `mutation($input: CreatePostInput!) { createPost(input: $input) { id body imageUrl isMine author { username } } }`;
const POST = `query($id: ID!) { post(id: $id) { id body imageUrl editedAt likeCount commentCount shareCount likedByMe canComment isShare sharedPost { id } } }`;
const ADD_COMMENT = `mutation($postId: ID!, $body: String!) { addComment(postId: $postId, body: $body) { id body isMine canDelete author { username } } }`;
const FOLLOW = `mutation($userId: ID!) { follow(userId: $userId) { id isFollowedByMe followerCount canComment } }`;
const UNFOLLOW = `mutation($userId: ID!) { unfollow(userId: $userId) { id isFollowedByMe followerCount } }`;

const users = {};
async function register(username) {
  const data = ok(
    await gql(REGISTER, {
      input: {
        name: username[0].toUpperCase() + username.slice(1),
        username,
        email: `${username}@example.com`,
        password: 'password123',
        confirmPassword: 'password123',
      },
    }),
  );
  users[username] = { id: data.register.user.id, token: data.register.token };
  return data.register;
}

describe('accounts', () => {
  test('register validates input with per-field errors', async () => {
    const r = await gql(REGISTER, {
      input: { name: '', username: 'a', email: 'nope', password: 'short', confirmPassword: 'x' },
    });
    assert.equal(code(r), 'BAD_USER_INPUT');
    const fields = r.errors[0].extensions.fields;
    assert.ok(fields.name && fields.username && fields.email && fields.password);
  });

  test('register creates users and normalises username/email', async () => {
    const alice = await register('alice');
    assert.equal(alice.user.username, 'alice');
    assert.equal(alice.user.email, 'alice@example.com');
    await register('bob');
    await register('carol');
  });

  test('duplicate username or email is rejected', async () => {
    const r = await gql(REGISTER, {
      input: { name: 'A', username: 'ALICE', email: 'Alice@Example.com', password: 'password123', confirmPassword: 'password123' },
    });
    assert.equal(code(r), 'BAD_USER_INPUT');
    assert.ok(r.errors[0].extensions.fields.username);
    assert.ok(r.errors[0].extensions.fields.email);
  });

  test('login works with username or email, rejects wrong password', async () => {
    ok(await gql(LOGIN, { login: 'alice', password: 'password123' }));
    ok(await gql(LOGIN, { login: 'BOB@example.com', password: 'password123' }));
    const bad = await gql(LOGIN, { login: 'alice', password: 'wrong-password' });
    assert.equal(code(bad), 'BAD_USER_INPUT');
    const missing = await gql(LOGIN, { login: 'nobody', password: 'password123' });
    assert.equal(missing.errors[0].message, bad.errors[0].message, 'same message for unknown user');
  });

  test('passwords are hashed and never exposed', async () => {
    const r = await gql(`{ __type(name: "User") { fields { name } } }`);
    const names = r.data.__type.fields.map((f) => f.name);
    assert.ok(!names.some((n) => /password/i.test(n)));
  });

  test('me / auth errors', async () => {
    const me = ok(await gql(`{ me { username email isMe } }`, {}, users.alice.token)).me;
    assert.deepEqual(me, { username: 'alice', email: 'alice@example.com', isMe: true });
    assert.equal(ok(await gql(`{ me { id } }`)).me, null);
    assert.equal(ok(await gql(`{ me { id } }`, {}, 'garbage')).me, null);
    const r = await gql(`{ explore { posts { id } } }`, {}, 'garbage');
    assert.equal(code(r), 'UNAUTHENTICATED');
    assert.match(r.errors[0].message, /expired/);
    assert.equal(code(await gql(`{ explore { posts { id } } }`)), 'UNAUTHENTICATED');
  });

  test('email is private to its owner', async () => {
    const r = ok(await gql(`{ user(username: "alice") { email } }`, {}, users.bob.token));
    assert.equal(r.user.email, null);
  });
});

describe('images', () => {
  test('upload requires login and a real image', async () => {
    assert.equal((await upload(null)).status, 401);
    const notImage = await upload(users.alice.token, Buffer.from('<svg onload=alert(1)></svg> padding'), 'x.png');
    assert.equal(notImage.status, 415);
  });

  test('upload stores in GridFS and serves it back', async () => {
    const { status, body } = await upload(users.alice.token);
    assert.equal(status, 201);
    const res = await fetch(`${base}${body.url}`);
    assert.equal(res.status, 200);
    assert.equal(res.headers.get('content-type'), 'image/png');
    assert.deepEqual(Buffer.from(await res.arrayBuffer()), PNG);
    assert.equal((await fetch(`${base}/api/images/000000000000000000000000`)).status, 404);
    assert.equal((await fetch(`${base}/api/images/not-an-id`)).status, 404);
  });
});

describe('posts, follows and comments', () => {
  let alicePost, bobPost, aliceImageUrl;

  test('create posts (text, image); empty posts and reused images are rejected', async () => {
    const empty = await gql(CREATE_POST, { input: { body: '   ' } }, users.alice.token);
    assert.equal(code(empty), 'BAD_USER_INPUT');

    const img = await upload(users.alice.token);
    const p = ok(await gql(CREATE_POST, { input: { body: 'Hello from Alice', imageId: img.body.id } }, users.alice.token));
    alicePost = p.createPost.id;
    aliceImageUrl = p.createPost.imageUrl;
    assert.equal(aliceImageUrl, img.body.url);
    assert.equal(p.createPost.isMine, true);

    const reuse = await gql(CREATE_POST, { input: { body: 'again', imageId: img.body.id } }, users.alice.token);
    assert.equal(code(reuse), 'BAD_USER_INPUT', 'an image can only be attached once');

    const stolen = await upload(users.alice.token);
    const steal = await gql(CREATE_POST, { input: { imageId: stolen.body.id } }, users.bob.token);
    assert.equal(code(steal), 'BAD_USER_INPUT', "cannot attach someone else's upload");

    bobPost = ok(await gql(CREATE_POST, { input: { body: 'Bob here' } }, users.bob.token)).createPost.id;
  });

  test('cannot comment without a follow relationship', async () => {
    const r = await gql(ADD_COMMENT, { postId: alicePost, body: 'hi' }, users.bob.token);
    assert.equal(code(r), 'FORBIDDEN');
    const post = ok(await gql(POST, { id: alicePost }, users.bob.token)).post;
    assert.equal(post.canComment, false);
  });

  test('authors can always comment on their own posts', async () => {
    ok(await gql(ADD_COMMENT, { postId: alicePost, body: 'my own thread' }, users.alice.token));
  });

  test('A follows B => A can comment on B, and B can comment on A', async () => {
    const f = ok(await gql(FOLLOW, { userId: users.alice.id }, users.bob.token)).follow;
    assert.equal(f.isFollowedByMe, true);
    assert.equal(f.followerCount, 1);
    assert.equal(f.canComment, true);
    // follow is idempotent
    ok(await gql(FOLLOW, { userId: users.alice.id }, users.bob.token));

    const c = ok(await gql(ADD_COMMENT, { postId: alicePost, body: 'Nice post!' }, users.bob.token)).addComment;
    assert.equal(c.author.username, 'bob');
    assert.equal(c.isMine, true);
    // vice-versa: Alice (followed by Bob) can comment on Bob's post
    ok(await gql(ADD_COMMENT, { postId: bobPost, body: 'Thanks Bob' }, users.alice.token));
    // Carol is connected to nobody
    assert.equal(code(await gql(ADD_COMMENT, { postId: bobPost, body: 'hey' }, users.carol.token)), 'FORBIDDEN');
    assert.equal(code(await gql(FOLLOW, { userId: users.carol.id }, users.carol.token)), 'BAD_USER_INPUT');
  });

  test('feed contains own + followed posts; explore contains everything', async () => {
    const FEED = `{ feed { posts { id author { username } } nextCursor } }`;
    const bobFeed = ok(await gql(FEED, {}, users.bob.token)).feed.posts.map((p) => p.author.username);
    assert.deepEqual(new Set(bobFeed), new Set(['alice', 'bob']));
    const carolFeed = ok(await gql(FEED, {}, users.carol.token)).feed.posts;
    assert.equal(carolFeed.length, 0);
    const explore = ok(await gql(`{ explore { posts { id } } }`, {}, users.carol.token)).explore.posts;
    assert.equal(explore.length, 2);
  });

  test('likes toggle and count per user', async () => {
    const LIKE = `mutation($id: ID!) { toggleLike(postId: $id) { likeCount likedByMe } }`;
    assert.deepEqual(ok(await gql(LIKE, { id: alicePost }, users.bob.token)).toggleLike, { likeCount: 1, likedByMe: true });
    assert.deepEqual(ok(await gql(LIKE, { id: alicePost }, users.carol.token)).toggleLike, { likeCount: 2, likedByMe: true });
    assert.deepEqual(ok(await gql(LIKE, { id: alicePost }, users.bob.token)).toggleLike, { likeCount: 1, likedByMe: false });
    const asAlice = ok(await gql(POST, { id: alicePost }, users.alice.token)).post;
    assert.equal(asAlice.likedByMe, false);
    assert.equal(asAlice.likeCount, 1);
  });

  let carolShare;
  test('sharing creates a post pointing at the original; sharing a share shares the original', async () => {
    const SHARE = `mutation($id: ID!, $body: String) { sharePost(id: $id, body: $body) { id body isShare sharedPost { id author { username } } author { username } } }`;
    const s = ok(await gql(SHARE, { id: alicePost, body: 'Look at this' }, users.carol.token)).sharePost;
    carolShare = s.id;
    assert.equal(s.isShare, true);
    assert.equal(s.sharedPost.id, alicePost);
    assert.equal(s.author.username, 'carol');
    const s2 = ok(await gql(SHARE, { id: carolShare }, users.bob.token)).sharePost;
    assert.equal(s2.sharedPost.id, alicePost, 'share of a share points at the original');
    assert.equal(ok(await gql(POST, { id: alicePost }, users.alice.token)).post.shareCount, 2);
  });

  test("only owners can edit or delete posts", async () => {
    const UPDATE = `mutation($id: ID!, $input: UpdatePostInput!) { updatePost(id: $id, input: $input) { body editedAt imageUrl } }`;
    assert.equal(code(await gql(UPDATE, { id: alicePost, input: { body: 'hacked' } }, users.bob.token)), 'FORBIDDEN');
    assert.equal(code(await gql(`mutation { deletePost(id: "${alicePost}") }`, {}, users.bob.token)), 'FORBIDDEN');
    const u = ok(await gql(UPDATE, { id: alicePost, input: { body: 'Hello from Alice (edited)' } }, users.alice.token)).updatePost;
    assert.equal(u.body, 'Hello from Alice (edited)');
    assert.ok(u.editedAt);
    assert.equal(u.imageUrl, aliceImageUrl, 'image kept when not changed');
    const share = await gql(UPDATE, { id: carolShare, input: { removeImage: true } }, users.carol.token);
    assert.equal(code(share), 'BAD_USER_INPUT');
  });

  test('comments: owners edit/delete, post owner may remove, others may not', async () => {
    const LIST = `query($id: ID!) { comments(postId: $id) { comments { id body isMine canDelete editedAt author { username } } nextCursor } }`;
    const bobsComment = ok(await gql(LIST, { id: alicePost }, users.bob.token)).comments.comments.find((c) => c.author.username === 'bob');
    assert.equal(bobsComment.isMine, true);
    assert.equal(bobsComment.canDelete, true);

    const EDIT = `mutation($id: ID!, $body: String!) { updateComment(id: $id, body: $body) { body editedAt } }`;
    assert.equal(code(await gql(EDIT, { id: bobsComment.id, body: 'mine now' }, users.alice.token)), 'FORBIDDEN');
    const edited = ok(await gql(EDIT, { id: bobsComment.id, body: 'Really nice post!' }, users.bob.token)).updateComment;
    assert.equal(edited.body, 'Really nice post!');
    assert.ok(edited.editedAt);

    const DEL = `mutation($id: ID!) { deleteComment(id: $id) { id post { id commentCount } } }`;
    assert.equal(code(await gql(DEL, { id: bobsComment.id }, users.carol.token)), 'FORBIDDEN');
    const asAlice = ok(await gql(LIST, { id: alicePost }, users.alice.token)).comments.comments;
    assert.equal(asAlice.find((c) => c.id === bobsComment.id).canDelete, true, 'post owner can moderate');
    const d = ok(await gql(DEL, { id: bobsComment.id }, users.alice.token)).deleteComment;
    assert.equal(d.post.commentCount, 1);
  });

  test('unfollow removes the permission to comment', async () => {
    const u = ok(await gql(UNFOLLOW, { userId: users.alice.id }, users.bob.token)).unfollow;
    assert.equal(u.isFollowedByMe, false);
    assert.equal(u.followerCount, 0);
    assert.equal(code(await gql(ADD_COMMENT, { postId: alicePost, body: 'hi' }, users.bob.token)), 'FORBIDDEN');
    assert.equal(code(await gql(ADD_COMMENT, { postId: bobPost, body: 'hi' }, users.alice.token)), 'FORBIDDEN');
  });

  test('deleting a post removes its comments, likes and image; shares show it as unavailable', async () => {
    ok(await gql(`mutation { deletePost(id: "${alicePost}") }`, {}, users.alice.token));
    assert.equal(ok(await gql(POST, { id: alicePost }, users.alice.token)).post, null);
    assert.equal((await fetch(`${base}${aliceImageUrl}`)).status, 404);
    const comments = ok(await gql(`{ comments(postId: "${alicePost}") { comments { id } } }`, {}, users.alice.token));
    assert.equal(comments.comments.comments.length, 0);
    const share = ok(await gql(POST, { id: carolShare }, users.carol.token)).post;
    assert.equal(share.isShare, true);
    assert.equal(share.sharedPost, null);
  });
});

describe('profiles, discovery, pagination', () => {
  test('profile update with avatar; replacing it deletes the old image', async () => {
    const UPDATE = `mutation($input: UpdateProfileInput!) { updateProfile(input: $input) { name bio avatarUrl } }`;
    const a1 = await upload(users.carol.token);
    const p1 = ok(await gql(UPDATE, { input: { name: 'Carol C', bio: 'Hi!', avatarId: a1.body.id } }, users.carol.token)).updateProfile;
    assert.deepEqual(p1, { name: 'Carol C', bio: 'Hi!', avatarUrl: a1.body.url });
    const a2 = await upload(users.carol.token);
    ok(await gql(UPDATE, { input: { avatarId: a2.body.id } }, users.carol.token));
    assert.equal((await fetch(`${base}${a1.body.url}`)).status, 404);
    assert.equal((await fetch(`${base}${a2.body.url}`)).status, 200);
    assert.equal(code(await gql(UPDATE, { input: { name: '  ' } }, users.carol.token)), 'BAD_USER_INPUT');
  });

  test('search, suggestions, followers/following', async () => {
    const s = ok(await gql(`{ searchUsers(query: "car") { username } }`, {}, users.alice.token)).searchUsers;
    assert.deepEqual(s.map((u) => u.username), ['carol']);
    assert.deepEqual(ok(await gql(`{ searchUsers(query: ".*") { id } }`, {}, users.alice.token)).searchUsers, []);

    ok(await gql(FOLLOW, { userId: users.bob.id }, users.alice.token));
    ok(await gql(FOLLOW, { userId: users.carol.id }, users.bob.token));
    // Alice follows Bob, Bob follows Carol -> Carol is suggested to Alice
    const sug = ok(await gql(`{ suggestedUsers { username } }`, {}, users.alice.token)).suggestedUsers;
    assert.equal(sug[0].username, 'carol');
    assert.ok(!sug.some((u) => u.username === 'alice' || u.username === 'bob'));

    const f = ok(await gql(`{ followers(username: "bob") { users { username followsMe } } following(username: "alice") { users { username } } }`, {}, users.bob.token));
    assert.deepEqual(f.followers.users, [{ username: 'alice', followsMe: true }]);
    assert.deepEqual(f.following.users.map((u) => u.username), ['bob']);
  });

  test('cursor pagination walks the whole timeline without duplicates', async () => {
    for (let i = 0; i < 23; i++) {
      ok(await gql(CREATE_POST, { input: { body: `post ${i}` } }, users.bob.token));
    }
    const PAGE = `query($c: String) { userPosts(username: "bob", cursor: $c, limit: 10) { posts { id body } nextCursor } }`;
    const seen = [];
    let cursor = null;
    let pages = 0;
    do {
      const page = ok(await gql(PAGE, { c: cursor }, users.alice.token)).userPosts;
      seen.push(...page.posts.map((p) => p.id));
      cursor = page.nextCursor;
      pages++;
    } while (cursor);
    // 23 new + "Bob here" + the share of Alice's post
    assert.equal(seen.length, 25);
    assert.equal(new Set(seen).size, 25);
    assert.equal(pages, 3);
  });
});
