import { useState } from 'react';
import { useMutation } from '@apollo/client/react';
import { Link as LinkIcon, Share2 } from 'lucide-react';

import { SHARE_POST } from '../graphql.js';
import { useAuth } from '../auth.jsx';
import { useToast } from '../toast.jsx';
import { errorMessage } from '../lib/errors.js';
import { addPostToFeeds, bumpPostCount } from '../lib/cacheUpdates.js';
import { Avatar, Modal, Spinner } from './ui.jsx';
import SharedPostEmbed from './SharedPostEmbed.jsx';
import { copyPostLink } from '../lib/share.js';

/** Share to your own timeline (optionally with a note), or copy the link. */
export default function ShareDialog({ post, onClose }) {
  const { me } = useAuth();
  const toast = useToast();
  const [body, setBody] = useState('');
  // Sharing a share shares the original.
  const original = post.isShare ? post.sharedPost : post;

  const [share, { loading }] = useMutation(SHARE_POST, {
    update: (cache, { data }) => {
      if (!data) return;
      addPostToFeeds(cache, data.sharePost, me);
      bumpPostCount(cache, original.id, 'shareCount', 1);
    },
  });

  const submit = async (e) => {
    e.preventDefault();
    try {
      await share({ variables: { id: original.id, body: body.trim() } });
      toast.success('Shared to your timeline');
      onClose();
    } catch (err) {
      toast.error(errorMessage(err));
    }
  };

  return (
    <Modal title="Share" onClose={loading ? () => {} : onClose} width={520}>
      <form onSubmit={submit} className="editor">
        <div className="editor-who">
          <Avatar user={me} size={40} link={false} />
          <div className="strong">{me.name}</div>
        </div>
        <textarea
          className="editor-text"
          rows={2}
          value={body}
          onChange={(e) => setBody(e.target.value)}
          placeholder="Say something about this…"
          maxLength={5000}
          autoFocus
          aria-label="Add a note"
        />
        <div className="editor-share">
          <SharedPostEmbed post={original} />
        </div>
        <div className="row-end">
          <button type="button" className="btn btn-secondary" onClick={() => copyPostLink(original.id, toast)}>
            <LinkIcon size={16} /> Copy link
          </button>
          <button type="submit" className="btn btn-primary" disabled={loading}>
            {loading ? <Spinner size={18} /> : <Share2 size={16} />} Share now
          </button>
        </div>
      </form>
    </Modal>
  );
}
