import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router';
import { useMutation, useQuery } from '@apollo/client/react';
import { Lock, SendHorizontal } from 'lucide-react';

import { ADD_COMMENT, COMMENTS, DELETE_COMMENT, UPDATE_COMMENT } from '../graphql.js';
import { useAuth } from '../auth.jsx';
import { useToast } from '../toast.jsx';
import { errorMessage } from '../lib/errors.js';
import { bumpPostCount } from '../lib/cacheUpdates.js';
import { firstName, fullDate, timeAgo } from '../lib/format.js';
import { Avatar, ConfirmDialog, RichText, Spinner } from './ui.jsx';
import FollowButton from './FollowButton.jsx';

function CommentInput({ post, focusSignal }) {
  const { me } = useAuth();
  const toast = useToast();
  const [body, setBody] = useState('');
  const inputRef = useRef(null);

  useEffect(() => {
    if (focusSignal) inputRef.current?.focus();
  }, [focusSignal]);

  const [addComment, { loading }] = useMutation(ADD_COMMENT, {
    update(cache, { data }) {
      if (!data) return;
      cache.modify({
        fields: {
          comments(existing, { storeFieldName, toReference }) {
            if (!existing || !storeFieldName.includes(`"postId":"${post.id}"`)) return existing;
            return { ...existing, comments: [toReference(data.addComment), ...existing.comments] };
          },
        },
      });
      bumpPostCount(cache, post.id, 'commentCount', 1);
    },
  });

  const submit = async (e) => {
    e.preventDefault();
    const text = body.trim();
    if (!text || loading) return;
    try {
      await addComment({ variables: { postId: post.id, body: text } });
      setBody('');
    } catch (err) {
      toast.error(errorMessage(err));
    }
  };

  return (
    <form className="comment-form" onSubmit={submit}>
      <Avatar user={me} size={32} />
      <div className="comment-input-wrap">
        <input
          ref={inputRef}
          className="comment-input"
          value={body}
          onChange={(e) => setBody(e.target.value)}
          placeholder="Write a comment…"
          maxLength={2000}
          aria-label="Write a comment"
        />
        <button type="submit" className="icon-btn send" disabled={!body.trim() || loading} aria-label="Send comment">
          {loading ? <Spinner size={18} /> : <SendHorizontal size={18} />}
        </button>
      </div>
    </form>
  );
}

function Comment({ comment }) {
  const toast = useToast();
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(comment.body);
  const [confirm, setConfirm] = useState(false);

  const [updateComment, { loading: saving }] = useMutation(UPDATE_COMMENT);
  const [deleteComment, { loading: deleting }] = useMutation(DELETE_COMMENT, {
    update(cache) {
      cache.evict({ id: cache.identify(comment) });
      cache.gc();
    },
  });

  const save = async (e) => {
    e.preventDefault();
    const text = draft.trim();
    if (!text) return;
    if (text === comment.body) return setEditing(false);
    try {
      await updateComment({ variables: { id: comment.id, body: text } });
      setEditing(false);
    } catch (err) {
      toast.error(errorMessage(err));
    }
  };

  const remove = async () => {
    try {
      await deleteComment({ variables: { id: comment.id } });
    } catch (err) {
      toast.error(errorMessage(err));
      setConfirm(false);
    }
  };

  return (
    <div className="comment">
      <Avatar user={comment.author} size={32} />
      <div className="comment-main">
        {editing ? (
          <form onSubmit={save} className="comment-edit">
            <input
              className="comment-input"
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              onKeyDown={(e) => e.key === 'Escape' && (setEditing(false), setDraft(comment.body))}
              maxLength={2000}
              autoFocus
              aria-label="Edit comment"
            />
            <div className="comment-edit-hint">
              Press Esc to{' '}
              <button type="button" className="link-btn" onClick={() => (setEditing(false), setDraft(comment.body))}>
                cancel
              </button>
              {' · '}
              <button type="submit" className="link-btn" disabled={saving || !draft.trim()}>
                {saving ? 'Saving…' : 'Save'}
              </button>
            </div>
          </form>
        ) : (
          <>
            <div className="bubble">
              <Link to={`/u/${comment.author.username}`} className="author">
                {comment.author.name}
              </Link>
              <div className="bubble-text">
                <RichText text={comment.body} />
              </div>
            </div>
            <div className="comment-actions">
              <span title={fullDate(comment.createdAt)}>{timeAgo(comment.createdAt)}</span>
              {comment.isMine && (
                <button type="button" className="link-btn" onClick={() => setEditing(true)}>
                  Edit
                </button>
              )}
              {comment.canDelete && (
                <button type="button" className="link-btn" onClick={() => setConfirm(true)}>
                  Delete
                </button>
              )}
              {comment.editedAt && <span title={fullDate(comment.editedAt)}>Edited</span>}
            </div>
          </>
        )}
      </div>
      {confirm && (
        <ConfirmDialog
          title="Delete comment?"
          message="Are you sure you want to delete this comment?"
          onConfirm={remove}
          onClose={() => setConfirm(false)}
          busy={deleting}
        />
      )}
    </div>
  );
}

/** Who may comment is decided by the server; `author.canComment` mirrors that rule. */
export default function Comments({ post, focusSignal }) {
  const { data, loading, error, fetchMore, refetch } = useQuery(COMMENTS, {
    variables: { postId: post.id },
    fetchPolicy: 'cache-and-network',
    nextFetchPolicy: 'cache-first',
  });
  const [loadingMore, setLoadingMore] = useState(false);
  const page = data?.comments;
  const canComment = post.author.canComment;

  const more = async () => {
    setLoadingMore(true);
    try {
      await fetchMore({ variables: { cursor: page.nextCursor } });
    } finally {
      setLoadingMore(false);
    }
  };

  return (
    <section className="comments" aria-label="Comments">
      {canComment ? (
        <CommentInput post={post} focusSignal={focusSignal} />
      ) : (
        <div className="comment-locked">
          <Lock size={16} />
          <span>
            Follow <strong>{firstName(post.author.name)}</strong> to join the conversation. People who follow
            each other, in either direction, can comment on each other&apos;s posts.
          </span>
          <FollowButton user={post.author} size="sm" />
        </div>
      )}

      {!page && loading && (
        <div className="center pad">
          <Spinner />
        </div>
      )}
      {!page && error && (
        <div className="muted small pad">
          Couldn&apos;t load comments.{' '}
          <button type="button" className="link-btn" onClick={() => refetch()}>
            Retry
          </button>
        </div>
      )}
      {page?.comments.map((c) => <Comment key={c.id} comment={c} />)}
      {page?.nextCursor && (
        <button type="button" className="link-btn more-comments" onClick={more} disabled={loadingMore}>
          {loadingMore ? 'Loading…' : 'View more comments'}
        </button>
      )}
    </section>
  );
}
