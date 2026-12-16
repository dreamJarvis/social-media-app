import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { useMutation } from '@apollo/client/react';
import { Globe, ImagePlus, X } from 'lucide-react';

import { CREATE_POST, UPDATE_POST } from '../graphql.js';
import { useAuth } from '../auth.jsx';
import { useToast } from '../toast.jsx';
import { useObjectUrl } from '../hooks.js';
import { mediaUrl } from '../lib/api.js';
import { errorMessage } from '../lib/errors.js';
import { ACCEPTED_IMAGES, prepareImage, uploadImage } from '../lib/upload.js';
import { addPostToFeeds } from '../lib/cacheUpdates.js';
import { firstName } from '../lib/format.js';
import { Avatar, Modal, Spinner } from './ui.jsx';
import SharedPostEmbed from './SharedPostEmbed.jsx';

const MAX_LENGTH = 5000;

function AutoGrowTextarea({ value, onChange, large, ...rest }) {
  const ref = useRef(null);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.min(el.scrollHeight, 360)}px`;
  }, [value, large]);
  return (
    <textarea
      ref={ref}
      className={`editor-text${large ? ' large' : ''}`}
      value={value}
      onChange={(e) => onChange(e.target.value)}
      maxLength={MAX_LENGTH}
      rows={3}
      {...rest}
    />
  );
}

/**
 * Create a post, or edit one (`post` given). Images are uploaded first
 * (REST -> GridFS) and the returned id is attached in the GraphQL mutation.
 */
export default function PostEditor({ post, onClose, startWithPicker = false }) {
  const { me } = useAuth();
  const toast = useToast();
  const editing = Boolean(post);
  const isShare = Boolean(post?.isShare);

  const [body, setBody] = useState(post?.body ?? '');
  const [file, setFile] = useState(null);
  const [keepExisting, setKeepExisting] = useState(Boolean(post?.imageUrl));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const fileInput = useRef(null);
  const preview = useObjectUrl(file);

  const [createPost] = useMutation(CREATE_POST, {
    update: (cache, { data }) => data && addPostToFeeds(cache, data.createPost, me),
  });
  const [updatePost] = useMutation(UPDATE_POST);

  useEffect(() => {
    if (startWithPicker) fileInput.current?.click();
  }, [startWithPicker]);

  const pickFile = async (e) => {
    const f = e.target.files?.[0];
    e.target.value = '';
    if (!f) return;
    try {
      await prepareImage(f); // validate early so errors show before posting
      setFile(f);
      setError('');
    } catch (err) {
      setError(err.message);
    }
  };

  const imageSrc = preview || (keepExisting ? mediaUrl(post?.imageUrl) : null);
  const text = body.trim();
  const unchanged = editing && text === (post.body ?? '').trim() && !file && keepExisting === Boolean(post.imageUrl);
  const canSubmit = !busy && !unchanged && (isShare || text || imageSrc);

  const submit = async (e) => {
    e.preventDefault();
    if (!canSubmit) return;
    setBusy(true);
    setError('');
    try {
      const imageId = file ? (await uploadImage(file)).id : undefined;
      if (editing) {
        const input = { body: text };
        if (imageId) input.imageId = imageId;
        else if (!keepExisting && post.imageUrl) input.removeImage = true;
        await updatePost({ variables: { id: post.id, input } });
        toast.success('Post updated');
      } else {
        await createPost({ variables: { input: { body: text, imageId } } });
        toast.success('Posted');
      }
      onClose();
    } catch (err) {
      setError(errorMessage(err));
      setBusy(false);
    }
  };

  return (
    <Modal title={editing ? 'Edit post' : 'Create post'} onClose={busy ? () => {} : onClose} width={520}>
      <form onSubmit={submit} className="editor">
        <div className="editor-who">
          <Avatar user={me} size={40} link={false} />
          <div>
            <div className="strong">{me.name}</div>
            <div className="audience">
              <Globe size={12} /> Public
            </div>
          </div>
        </div>

        <AutoGrowTextarea
          value={body}
          onChange={setBody}
          large={!imageSrc && !isShare && body.length < 85}
          placeholder={isShare ? 'Say something about this…' : `What's on your mind, ${firstName(me.name)}?`}
          autoFocus
          aria-label="Post text"
        />

        {imageSrc && (
          <div className="editor-image">
            <img src={imageSrc} alt="Selected" />
            <button
              type="button"
              className="icon-btn filled editor-image-remove"
              aria-label="Remove photo"
              onClick={() => {
                setFile(null);
                setKeepExisting(false);
              }}
            >
              <X size={18} />
            </button>
          </div>
        )}

        {isShare && (
          <div className="editor-share">
            <SharedPostEmbed post={post.sharedPost} />
          </div>
        )}

        {!isShare && (
          <div className="editor-add">
            <span>Add to your post</span>
            <button type="button" className="icon-btn photo" onClick={() => fileInput.current?.click()} aria-label="Add photo">
              <ImagePlus size={22} />
            </button>
            <input ref={fileInput} type="file" accept={ACCEPTED_IMAGES} hidden onChange={pickFile} />
          </div>
        )}

        {error && <div className="form-error">{error}</div>}
        {body.length > MAX_LENGTH - 200 && (
          <div className="char-count">
            {body.length}/{MAX_LENGTH}
          </div>
        )}

        <button type="submit" className="btn btn-primary btn-block btn-lg" disabled={!canSubmit}>
          {busy ? <Spinner size={18} label="Saving" /> : editing ? 'Save' : 'Post'}
        </button>
      </form>
    </Modal>
  );
}
