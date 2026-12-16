import { useState } from 'react';
import { Link, useNavigate } from 'react-router';
import { useMutation } from '@apollo/client/react';
import { Ellipsis, Globe, Link as LinkIcon, MessageCircle, Pencil, Share2, ThumbsUp, Trash } from 'lucide-react';

import { DELETE_POST, TOGGLE_LIKE } from '../graphql.js';
import { useAuth } from '../auth.jsx';
import { useToast } from '../toast.jsx';
import { mediaUrl } from '../lib/api.js';
import { errorMessage } from '../lib/errors.js';
import { removePostFromCache } from '../lib/cacheUpdates.js';
import { copyPostLink } from '../lib/share.js';
import { fullDate, plural, timeAgo } from '../lib/format.js';
import { Avatar, ConfirmDialog, Menu, RichText } from './ui.jsx';
import SharedPostEmbed from './SharedPostEmbed.jsx';
import PostEditor from './PostEditor.jsx';
import ShareDialog from './ShareDialog.jsx';
import Comments from './Comments.jsx';

export default function PostCard({ post, expanded = false, onDeleted }) {
  const { me } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();
  const [showComments, setShowComments] = useState(expanded);
  const [focusComment, setFocusComment] = useState(0);
  const [editing, setEditing] = useState(false);
  const [sharing, setSharing] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);

  const [toggleLike] = useMutation(TOGGLE_LIKE);
  const [deletePost, { loading: deleting }] = useMutation(DELETE_POST);

  const like = () =>
    toggleLike({
      variables: { postId: post.id },
      optimisticResponse: {
        toggleLike: {
          __typename: 'Post',
          id: post.id,
          likedByMe: !post.likedByMe,
          likeCount: post.likeCount + (post.likedByMe ? -1 : 1),
        },
      },
    }).catch((err) => toast.error(errorMessage(err)));

  const remove = async () => {
    try {
      await deletePost({ variables: { id: post.id }, update: (cache) => removePostFromCache(cache, post, me) });
      toast.success('Post deleted');
      onDeleted?.();
    } catch (err) {
      toast.error(errorMessage(err));
      setConfirmDelete(false);
    }
  };

  const openComments = () => {
    if (!showComments) setShowComments(true);
    setFocusComment((n) => n + 1);
  };

  const { author } = post;
  const largeText = !post.imageUrl && !post.isShare && post.body.length > 0 && post.body.length < 85;

  return (
    <article className="card post">
      <header className="post-head">
        <Avatar user={author} size={40} />
        <div className="post-meta">
          <div>
            <Link to={`/u/${author.username}`} className="author">
              {author.name}
            </Link>
            {post.isShare && <span className="muted"> shared a post</span>}
          </div>
          <div className="time-row">
            <Link to={`/posts/${post.id}`} className="time" title={fullDate(post.createdAt)}>
              {timeAgo(post.createdAt)}
            </Link>
            <span aria-hidden="true">·</span>
            <Globe size={12} aria-label="Public" />
            {post.editedAt && (
              <span className="edited" title={`Edited ${fullDate(post.editedAt)}`}>
                · Edited
              </span>
            )}
          </div>
        </div>
        <Menu
          trigger={(props) => (
            <button type="button" className="icon-btn" aria-label="Post options" {...props}>
              <Ellipsis size={20} />
            </button>
          )}
          items={[
            post.isMine && { label: 'Edit post', icon: <Pencil size={18} />, onClick: () => setEditing(true) },
            { label: 'Copy link', icon: <LinkIcon size={18} />, onClick: () => copyPostLink(post.id, toast) },
            post.isMine && { label: 'Delete post', icon: <Trash size={18} />, danger: true, onClick: () => setConfirmDelete(true) },
          ]}
        />
      </header>

      {post.body && (
        <div className={`post-text${largeText ? ' large' : ''}`}>
          <RichText text={post.body} />
        </div>
      )}

      {post.imageUrl && (
        <button type="button" className="post-image" onClick={() => navigate(`/posts/${post.id}`)} aria-label="Open post">
          <img src={mediaUrl(post.imageUrl)} alt="" loading="lazy" />
        </button>
      )}

      {post.isShare && (
        <div className="post-embed-wrap">
          <SharedPostEmbed post={post.sharedPost} />
        </div>
      )}

      {(post.likeCount > 0 || post.commentCount > 0 || post.shareCount > 0) && (
        <div className="post-stats">
          <span className="likes">
            {post.likeCount > 0 && (
              <>
                <span className="like-bubble">
                  <ThumbsUp size={11} fill="currentColor" />
                </span>
                {post.likedByMe
                  ? post.likeCount === 1
                    ? 'You'
                    : `You and ${plural(post.likeCount - 1, 'other')}`
                  : post.likeCount.toLocaleString()}
              </>
            )}
          </span>
          <span className="counts">
            {post.commentCount > 0 && (
              <button type="button" className="link-btn" onClick={() => setShowComments((s) => !s)}>
                {plural(post.commentCount, 'comment')}
              </button>
            )}
            {post.shareCount > 0 && <span>{plural(post.shareCount, 'share')}</span>}
          </span>
        </div>
      )}

      <div className="post-actions">
        <button type="button" className={`action-btn${post.likedByMe ? ' liked' : ''}`} onClick={like} aria-pressed={post.likedByMe}>
          <ThumbsUp size={20} fill={post.likedByMe ? 'currentColor' : 'none'} /> Like
        </button>
        <button type="button" className="action-btn" onClick={openComments}>
          <MessageCircle size={20} /> Comment
        </button>
        <button type="button" className="action-btn" onClick={() => setSharing(true)} disabled={post.isShare && !post.sharedPost}>
          <Share2 size={20} /> Share
        </button>
      </div>

      {showComments && <Comments post={post} focusSignal={focusComment} />}

      {editing && <PostEditor post={post} onClose={() => setEditing(false)} />}
      {sharing && <ShareDialog post={post} onClose={() => setSharing(false)} />}
      {confirmDelete && (
        <ConfirmDialog
          title="Delete post?"
          message={
            post.isShare
              ? 'This removes the share from your timeline. The original post is not affected.'
              : 'This permanently deletes the post along with its photo, comments and likes.'
          }
          onConfirm={remove}
          onClose={() => setConfirmDelete(false)}
          busy={deleting}
        />
      )}
    </article>
  );
}
