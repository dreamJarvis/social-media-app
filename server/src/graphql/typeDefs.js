export const typeDefs = /* GraphQL */ `
  type User {
    id: ID!
    username: String!
    name: String!
    "Only returned to the account owner."
    email: String
    bio: String!
    avatarUrl: String
    coverUrl: String
    createdAt: String!
    followerCount: Int!
    followingCount: Int!
    postCount: Int!
    isMe: Boolean!
    "The viewer follows this user."
    isFollowedByMe: Boolean!
    "This user follows the viewer."
    followsMe: Boolean!
    "The viewer may comment on this user's posts (see canComment in the server)."
    canComment: Boolean!
  }

  type Post {
    id: ID!
    author: User!
    body: String!
    imageUrl: String
    "True when this post is a share of another post."
    isShare: Boolean!
    "The shared original. Null if this is not a share or the original was deleted."
    sharedPost: Post
    likeCount: Int!
    commentCount: Int!
    shareCount: Int!
    likedByMe: Boolean!
    isMine: Boolean!
    canComment: Boolean!
    createdAt: String!
    editedAt: String
  }

  type Comment {
    id: ID!
    postId: ID!
    author: User!
    body: String!
    createdAt: String!
    editedAt: String
    "The viewer wrote this comment (may edit and delete it)."
    isMine: Boolean!
    "The viewer wrote this comment or owns the post it is on."
    canDelete: Boolean!
  }

  type PostPage {
    posts: [Post!]!
    nextCursor: String
  }

  type CommentPage {
    comments: [Comment!]!
    nextCursor: String
  }

  type UserPage {
    users: [User!]!
    nextCursor: String
  }

  type AuthPayload {
    token: String!
    user: User!
  }

  type DeletedComment {
    id: ID!
    post: Post!
  }

  input RegisterInput {
    name: String!
    username: String!
    email: String!
    password: String!
    confirmPassword: String!
  }

  input UpdateProfileInput {
    name: String
    bio: String
    "Id returned by POST /api/uploads."
    avatarId: ID
    coverId: ID
    removeAvatar: Boolean
    removeCover: Boolean
  }

  input CreatePostInput {
    body: String
    "Id returned by POST /api/uploads."
    imageId: ID
  }

  input UpdatePostInput {
    body: String
    imageId: ID
    removeImage: Boolean
  }

  type Query {
    me: User
    user(username: String!): User
    "Posts by the viewer and the people they follow, newest first."
    feed(cursor: String, limit: Int): PostPage!
    "Every post on the network, newest first."
    explore(cursor: String, limit: Int): PostPage!
    userPosts(username: String!, cursor: String, limit: Int): PostPage!
    post(id: ID!): Post
    comments(postId: ID!, cursor: String, limit: Int): CommentPage!
    searchUsers(query: String!, limit: Int): [User!]!
    suggestedUsers(limit: Int): [User!]!
    followers(username: String!, cursor: String, limit: Int): UserPage!
    following(username: String!, cursor: String, limit: Int): UserPage!
  }

  type Mutation {
    register(input: RegisterInput!): AuthPayload!
    "login accepts a username or an email address."
    login(login: String!, password: String!): AuthPayload!
    updateProfile(input: UpdateProfileInput!): User!

    createPost(input: CreatePostInput!): Post!
    updatePost(id: ID!, input: UpdatePostInput!): Post!
    deletePost(id: ID!): ID!
    "Shares a post to the viewer's timeline. Sharing a share shares its original."
    sharePost(id: ID!, body: String): Post!
    toggleLike(postId: ID!): Post!

    addComment(postId: ID!, body: String!): Comment!
    updateComment(id: ID!, body: String!): Comment!
    deleteComment(id: ID!): DeletedComment!

    follow(userId: ID!): User!
    unfollow(userId: ID!): User!
  }
`;
