# Pingle

A social network in the style of Facebook. People sign up, post text and photos, follow each other, like, comment and share. Built with React, GraphQL, Node.js and MongoDB.

## Features

- **Accounts**: sign up and log in with a username or email. Passwords are hashed with bcrypt, and sessions use JWTs that last 7 days.
- **Posts**: create, edit and delete your own posts, with text and an optional photo.
- **Photos**: images are stored in MongoDB GridFS. The server checks the file's real type and accepts only JPEG, PNG, GIF or WebP up to 5 MB. Large photos are downscaled in the browser before upload.
- **Likes**: like or unlike any post. The count updates instantly.
- **Shares**: share a post to your timeline with an optional note, or copy its link. Sharing a share shares the original post. If the original is deleted, its shares show "This content isn't available".
- **Comments**: write, edit and delete your own comments. The owner of a post can also remove any comment on it. Who may comment is controlled by follows (see below).
- **Follows**: follow and unfollow people. Profiles have Followers and Following lists, and the sidebar suggests "People you may know".
- **Feed and Explore**: the home feed shows your posts and those of people you follow. Explore shows every post. Both scroll infinitely.
- **Profiles**: cover photo, profile picture, bio, follower counts, and Posts / Followers / Following tabs.
- **Search**: search people by name or username.
- **Interface**: Facebook-style layout that works on phones and desktops, plus a dark mode.

### Who can comment

> If user A follows user B, then A can comment under B's posts, and vice versa.

A follow in **either direction** connects two people. When A follows B, A can comment on B's posts and B can comment on A's posts. Everyone can comment on their own posts. People who aren't connected see a "Follow … to join the conversation" prompt instead of the comment box.

The server enforces this rule in a single function, `canComment` in [server/src/graphql/helpers.js](server/src/graphql/helpers.js). To make it one-directional (only followers may comment), delete the `followsMe` check there.

## Architecture

```
            Browser (React 19 SPA, Apollo Client 4)
                      │  HTTPS, same origin
                      ▼
 ┌──────────────────────────────────────────────────┐
 │  Node.js web service (Express 5)                 │
 │   /graphql            Apollo Server 5: all data  │
 │   /api/uploads        image upload (multipart)   │
 │   /api/images/:id     image download (cached)    │
 │   /api/health         health check               │
 │   /*                  built React app            │
 └──────────────────────┬───────────────────────────┘
                        ▼
        MongoDB (Atlas in production)
        users · posts · comments · likes · follows
        images.files / images.chunks (GridFS)
```

- **A single stateless app server** serves both the API and the web app from the same origin, so no CORS or cookie setup is needed, and it can scale horizontally.
- **GraphQL for data, REST for files.** Apollo recommends keeping file uploads out of GraphQL, so the client uploads a photo to `/api/uploads` and then passes the returned id to `createPost`.
- **Separate collections** for comments, likes and follows, with unique indexes so a user can't like a post twice or follow someone twice. Like, comment and share counts are kept on each post and updated with `$inc`.
- **Feeds are built when read** (fan-out on read), using keyset pagination on `_id`. That's the right trade-off at this scale. At a much larger scale you would precompute each user's timeline instead.
- **DataLoader** batches database lookups within each request, so a page of posts costs a fixed number of queries.
- **Security**: helmet headers with a strict Content-Security-Policy, rate limits (stricter on login and sign-up), file-type checks on uploads, ownership checks on every edit and delete, emails visible only to their owner, generic error messages and no schema introspection in production.

```
server/            API (Node, Express, Apollo Server, Mongoose)
  src/models/        User, Post, Comment, Like, Follow
  src/graphql/       schema, resolvers, DataLoaders, permission rule
  src/images.js      GridFS storage + upload/download routes
  test/              end-to-end API tests (real HTTP + MongoDB)
client/            React app (Vite)
  src/pages/         Login/Register, Feed, Explore, Profile, Post, Search
  src/components/    PostCard, Comments, PostEditor, ShareDialog, ...
render.yaml        one-click Render deployment
Dockerfile         container image for any other host
```

## Run it locally

Requires **Node.js 20.19 or newer** (22 LTS recommended).

```bash
npm install
npm run dev
```

Open http://localhost:5173. If `MONGODB_URI` isn't set, development starts an embedded MongoDB and keeps its data in `.data/mongo`, so you don't need to install MongoDB. The first start downloads the MongoDB binary, about 100 MB.

To use your own MongoDB, copy `.env.example` to `.env` and set `MONGODB_URI`.

Other commands:

| Command | What it does |
| --- | --- |
| `npm test` | API tests: auth, uploads, follows and comment permission, ownership rules, likes, shares, delete cascades, pagination |
| `npm run build` | Builds the client into `client/dist` |
| `npm start` | Starts the server and serves `client/dist` (set `NODE_ENV=production`, `MONGODB_URI`, `JWT_SECRET`) |
| `docker compose up --build` | Runs MongoDB and the app at http://localhost:5000 |

## Deploy

Recommended free setup: **MongoDB Atlas** for the database and **Render** for the app.

### 1. Database: MongoDB Atlas

1. Create a free **M0** cluster at https://cloud.mongodb.com.
2. **Database Access**: add a database user with a strong password.
3. **Network Access**: allow `0.0.0.0/0`. Render's free tier has no fixed outgoing IP address, so you can't allow a single address.
4. **Connect → Drivers**: copy the connection string, then add the database name `pingle` and your password:
   `mongodb+srv://USER:PASSWORD@CLUSTER.mongodb.net/pingle?retryWrites=true&w=majority`

> **`querySrv ECONNREFUSED` when running locally on Windows?** Node's DNS resolver on some Windows networks can't do the SRV lookup that `mongodb+srv://` addresses need. Hosting providers aren't affected. Locally, use the cluster's standard address instead: in Atlas choose **Connect → Drivers**, pick an older driver version, and copy the `mongodb://host1,host2,host3/...` string. Remember to add `/pingle` after the hosts.

### 2. App server: Render

1. Push this repository to GitHub.
2. In Render, choose **New → Blueprint** and select the repository. Render reads [render.yaml](render.yaml).
3. Paste the Atlas connection string when asked for `MONGODB_URI`. `JWT_SECRET` is generated automatically.
4. Deploy. The app goes live at `https://pingle-XXXX.onrender.com`, and `/api/health` should return `{"ok":true,"db":"up"}`.

Free Render services sleep after about 15 minutes without traffic, so the first request after that takes around a minute. Uploaded photos live in MongoDB, so redeploys and restarts don't lose them.

### Other hosts

- **Docker hosts** (Railway, Fly.io, Google Cloud Run, a VPS): build the [Dockerfile](Dockerfile) and set `MONGODB_URI` and `JWT_SECRET`. The container listens on `PORT` (default 5000).
- **Client and API on different domains** (for example the client on Vercel or Netlify): build the client with `VITE_API_URL=https://your-api.example.com`, set `CORS_ORIGINS=https://your-client.example.com` on the API, and add a rewrite so every path serves `index.html`.

### Environment variables

| Name | Required | Default | Purpose |
| --- | --- | --- | --- |
| `MONGODB_URI` | production | embedded DB in dev | MongoDB connection string |
| `JWT_SECRET` | production | dev-only value | Signs login tokens (32+ random characters) |
| `NODE_ENV` | | | `production` turns on strict config checks, hides error details and disables introspection |
| `PORT` | | `5000` | HTTP port |
| `JWT_EXPIRES_IN` | | `7d` | How long a login lasts |
| `CORS_ORIGINS` | | (none) | Comma-separated client origins when the client is hosted on another domain |
| `MAX_UPLOAD_MB` | | `5` | Maximum image upload size |
| `HTTPS_ONLY` | | `true` in production | Sends HSTS and `upgrade-insecure-requests`. Set `false` to serve production over plain HTTP |
| `TRUST_PROXY` | | `1` in production | Number of reverse proxies in front of the app, used for client IPs in rate limiting |

## API

GraphQL endpoint: `POST /graphql`. In development you can open `http://localhost:5000/graphql` in a browser to explore the schema. The schema is in [server/src/graphql/typeDefs.js](server/src/graphql/typeDefs.js).

- **Queries**: `me`, `user`, `feed`, `explore`, `userPosts`, `post`, `comments`, `searchUsers`, `suggestedUsers`, `followers`, `following`
- **Mutations**: `register`, `login`, `updateProfile`, `createPost`, `updatePost`, `deletePost`, `sharePost`, `toggleLike`, `addComment`, `updateComment`, `deleteComment`, `follow`, `unfollow`
- **REST**: `POST /api/uploads` (multipart field `image`, needs `Authorization: Bearer <token>`) returns `{ id, url }`. `GET /api/images/:id` returns the image.

Lists use cursor pagination: pass the previous page's `nextCursor` as `cursor`. A `nextCursor` of `null` means there are no more pages.
