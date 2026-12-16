import { useState } from 'react';
import { Image as ImageIcon, PenLine } from 'lucide-react';

import { useAuth } from '../auth.jsx';
import { firstName } from '../lib/format.js';
import { Avatar } from './ui.jsx';
import PostEditor from './PostEditor.jsx';

/** The "What's on your mind?" card at the top of feeds. */
export default function Composer() {
  const { me } = useAuth();
  const [open, setOpen] = useState(null); // null | 'text' | 'photo'

  return (
    <div className="card composer">
      <div className="composer-top">
        <Avatar user={me} size={40} />
        <button type="button" className="composer-input" onClick={() => setOpen('text')}>
          What&apos;s on your mind, {firstName(me.name)}?
        </button>
      </div>
      <div className="composer-actions">
        <button type="button" className="action-btn" onClick={() => setOpen('photo')}>
          <ImageIcon size={22} className="c-green" /> Photo
        </button>
        <button type="button" className="action-btn" onClick={() => setOpen('text')}>
          <PenLine size={22} className="c-blue" /> Write a post
        </button>
      </div>
      {open && <PostEditor onClose={() => setOpen(null)} startWithPicker={open === 'photo'} />}
    </div>
  );
}
