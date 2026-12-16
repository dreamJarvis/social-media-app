import { Link } from 'react-router';

import { Avatar } from './ui.jsx';
import FollowButton from './FollowButton.jsx';

/** A person with avatar, name, @username and a follow button. */
export default function UserRow({ user, size = 40, showBio = false, compact = false }) {
  return (
    <div className={`user-row${compact ? ' compact' : ''}`}>
      <Avatar user={user} size={size} />
      <div className="user-row-text">
        <Link to={`/u/${user.username}`} className="author">
          {user.name}
        </Link>
        <div className="muted small">
          @{user.username}
          {user.followsMe && <span className="badge">Follows you</span>}
        </div>
        {showBio && user.bio && <div className="small bio-line">{user.bio}</div>}
      </div>
      <FollowButton user={user} size="sm" />
    </div>
  );
}
