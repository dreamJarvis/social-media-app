import { useMutation } from '@apollo/client/react';
import { UserCheck, UserPlus } from 'lucide-react';

import { FOLLOW, UNFOLLOW } from '../graphql.js';
import { useAuth } from '../auth.jsx';
import { useToast } from '../toast.jsx';
import { errorMessage } from '../lib/errors.js';
import { invalidateAfterFollowChange } from '../lib/cacheUpdates.js';

export default function FollowButton({ user, size = 'md', block = false }) {
  const { me } = useAuth();
  const toast = useToast();
  const variables = { userId: user.id };

  const [follow, { loading: following }] = useMutation(FOLLOW, {
    variables,
    update: (cache) => invalidateAfterFollowChange(cache, me.id, +1),
  });
  const [unfollow, { loading: unfollowing }] = useMutation(UNFOLLOW, {
    variables,
    update: (cache) => invalidateAfterFollowChange(cache, me.id, -1),
  });

  if (!me || user.isMe || user.id === me.id) return null;
  const busy = following || unfollowing;
  const cls = `btn btn-${size}${block ? ' btn-block' : ''}`;

  const run = async (fn, okMessage) => {
    try {
      await fn();
      if (okMessage) toast.success(okMessage);
    } catch (err) {
      toast.error(errorMessage(err));
    }
  };

  if (user.isFollowedByMe) {
    return (
      <button
        type="button"
        className={`${cls} btn-secondary follow-toggle`}
        disabled={busy}
        onClick={() => run(unfollow)}
        title={`Unfollow ${user.name}`}
      >
        <UserCheck size={16} />
        <span className="when-idle">Following</span>
        <span className="when-hover">Unfollow</span>
      </button>
    );
  }
  return (
    <button
      type="button"
      className={`${cls} btn-primary`}
      disabled={busy}
      onClick={() => run(follow, `You're now following ${user.name}`)}
    >
      <UserPlus size={16} />
      {user.followsMe ? 'Follow back' : 'Follow'}
    </button>
  );
}
