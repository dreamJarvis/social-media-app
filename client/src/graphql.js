import { gql } from '@apollo/client';

export const USER_BASIC = gql`
  fragment UserBasic on User {
    id
    username
    name
    avatarUrl
  }
`;

// Relationship fields: drive Follow buttons and who may comment.
export const USER_RELATION = gql`
  fragment UserRelation on User {
    id
    isMe
    isFollowedByMe
    followsMe
    canComment
  }
`;

export const USER_CARD = gql`
  fragment UserCard on User {
    ...UserBasic
    ...UserRelation
    bio
  }
  ${USER_BASIC}
  ${USER_RELATION}
`;

export const POST_FIELDS = gql`
  fragment PostFields on Post {
    id
    body
    imageUrl
    createdAt
    editedAt
    likeCount
    commentCount
    shareCount
    likedByMe
    isMine
    isShare
    author {
      ...UserBasic
      ...UserRelation
    }
    sharedPost {
      id
      body
      imageUrl
      createdAt
      editedAt
      author {
        ...UserBasic
      }
    }
  }
  ${USER_BASIC}
  ${USER_RELATION}
`;

export const COMMENT_FIELDS = gql`
  fragment CommentFields on Comment {
    id
    postId
    body
    createdAt
    editedAt
    isMine
    canDelete
    author {
      ...UserBasic
    }
  }
  ${USER_BASIC}
`;

// ---- Auth / me -----------------------------------------------------------

export const ME = gql`
  query Me {
    me {
      ...UserBasic
      email
      bio
      coverUrl
      followerCount
      followingCount
    }
  }
  ${USER_BASIC}
`;

export const LOGIN = gql`
  mutation Login($login: String!, $password: String!) {
    login(login: $login, password: $password) {
      token
      user {
        id
      }
    }
  }
`;

export const REGISTER = gql`
  mutation Register($input: RegisterInput!) {
    register(input: $input) {
      token
      user {
        id
      }
    }
  }
`;

// ---- Posts ---------------------------------------------------------------

export const FEED = gql`
  query Feed($cursor: String) {
    feed(cursor: $cursor, limit: 10) {
      posts {
        ...PostFields
      }
      nextCursor
    }
  }
  ${POST_FIELDS}
`;

export const EXPLORE = gql`
  query Explore($cursor: String) {
    explore(cursor: $cursor, limit: 10) {
      posts {
        ...PostFields
      }
      nextCursor
    }
  }
  ${POST_FIELDS}
`;

export const USER_POSTS = gql`
  query UserPosts($username: String!, $cursor: String) {
    userPosts(username: $username, cursor: $cursor, limit: 10) {
      posts {
        ...PostFields
      }
      nextCursor
    }
  }
  ${POST_FIELDS}
`;

export const POST = gql`
  query Post($id: ID!) {
    post(id: $id) {
      ...PostFields
    }
  }
  ${POST_FIELDS}
`;

export const CREATE_POST = gql`
  mutation CreatePost($input: CreatePostInput!) {
    createPost(input: $input) {
      ...PostFields
    }
  }
  ${POST_FIELDS}
`;

export const UPDATE_POST = gql`
  mutation UpdatePost($id: ID!, $input: UpdatePostInput!) {
    updatePost(id: $id, input: $input) {
      id
      body
      imageUrl
      editedAt
    }
  }
`;

export const DELETE_POST = gql`
  mutation DeletePost($id: ID!) {
    deletePost(id: $id)
  }
`;

export const SHARE_POST = gql`
  mutation SharePost($id: ID!, $body: String) {
    sharePost(id: $id, body: $body) {
      ...PostFields
    }
  }
  ${POST_FIELDS}
`;

export const TOGGLE_LIKE = gql`
  mutation ToggleLike($postId: ID!) {
    toggleLike(postId: $postId) {
      id
      likeCount
      likedByMe
    }
  }
`;

// ---- Comments ------------------------------------------------------------

export const COMMENTS = gql`
  query Comments($postId: ID!, $cursor: String) {
    comments(postId: $postId, cursor: $cursor, limit: 10) {
      comments {
        ...CommentFields
      }
      nextCursor
    }
  }
  ${COMMENT_FIELDS}
`;

export const ADD_COMMENT = gql`
  mutation AddComment($postId: ID!, $body: String!) {
    addComment(postId: $postId, body: $body) {
      ...CommentFields
    }
  }
  ${COMMENT_FIELDS}
`;

export const UPDATE_COMMENT = gql`
  mutation UpdateComment($id: ID!, $body: String!) {
    updateComment(id: $id, body: $body) {
      id
      body
      editedAt
    }
  }
`;

export const DELETE_COMMENT = gql`
  mutation DeleteComment($id: ID!) {
    deleteComment(id: $id) {
      id
      post {
        id
        commentCount
      }
    }
  }
`;

// ---- People --------------------------------------------------------------

export const PROFILE = gql`
  query Profile($username: String!) {
    user(username: $username) {
      ...UserCard
      email
      coverUrl
      createdAt
      followerCount
      followingCount
      postCount
    }
  }
  ${USER_CARD}
`;

export const UPDATE_PROFILE = gql`
  mutation UpdateProfile($input: UpdateProfileInput!) {
    updateProfile(input: $input) {
      id
      name
      bio
      avatarUrl
      coverUrl
    }
  }
`;

export const FOLLOW = gql`
  mutation Follow($userId: ID!) {
    follow(userId: $userId) {
      ...UserRelation
      followerCount
    }
  }
  ${USER_RELATION}
`;

export const UNFOLLOW = gql`
  mutation Unfollow($userId: ID!) {
    unfollow(userId: $userId) {
      ...UserRelation
      followerCount
    }
  }
  ${USER_RELATION}
`;

export const SUGGESTED_USERS = gql`
  query SuggestedUsers {
    suggestedUsers(limit: 6) {
      ...UserCard
    }
  }
  ${USER_CARD}
`;

export const SEARCH_USERS = gql`
  query SearchUsers($query: String!, $limit: Int) {
    searchUsers(query: $query, limit: $limit) {
      ...UserCard
    }
  }
  ${USER_CARD}
`;

export const FOLLOWERS = gql`
  query Followers($username: String!, $cursor: String) {
    followers(username: $username, cursor: $cursor, limit: 24) {
      users {
        ...UserCard
      }
      nextCursor
    }
  }
  ${USER_CARD}
`;

export const FOLLOWING = gql`
  query Following($username: String!, $cursor: String) {
    following(username: $username, cursor: $cursor, limit: 24) {
      users {
        ...UserCard
      }
      nextCursor
    }
  }
  ${USER_CARD}
`;
