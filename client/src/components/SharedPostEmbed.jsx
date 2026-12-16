import { Link } from 'react-router';
import { Lock } from 'lucide-react';

import { mediaUrl } from '../lib/api.js';
import { fullDate, timeAgo } from '../lib/format.js';
import { Avatar, RichText } from './ui.jsx';

/** The original post shown inside a share. `post` is null if it was deleted. */
export default function SharedPostEmbed({ post }) {
  if (!post) {
    return (
      <div className="embed embed-missing">
        <Lock size={20} />
        <div>
          <div className="strong">This content isn&apos;t available right now</div>
          <div className="muted small">The owner deleted it, so it can no longer be viewed.</div>
        </div>
      </div>
    );
  }
  return (
    <div className="embed">
      {post.imageUrl && (
        <Link to={`/posts/${post.id}`} className="post-image">
          <img src={mediaUrl(post.imageUrl)} alt="" loading="lazy" />
        </Link>
      )}
      <div className="embed-body">
        <div className="post-head">
          <Avatar user={post.author} size={32} />
          <div className="post-meta">
            <Link to={`/u/${post.author.username}`} className="author">
              {post.author.name}
            </Link>
            <Link to={`/posts/${post.id}`} className="time" title={fullDate(post.createdAt)}>
              {timeAgo(post.createdAt)}
            </Link>
          </div>
        </div>
        {post.body && (
          <div className="post-text">
            <RichText text={post.body} />
          </div>
        )}
      </div>
    </div>
  );
}
