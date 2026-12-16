import { useRef, useState } from 'react';
import { Link, NavLink, useParams } from 'react-router';
import { useMutation, useQuery } from '@apollo/client/react';
import { Camera, CalendarDays, Mail, Pencil, Trash, Upload, Users } from 'lucide-react';

import { FOLLOWERS, FOLLOWING, PROFILE, UPDATE_PROFILE, USER_POSTS } from '../graphql.js';
import { useToast } from '../toast.jsx';
import { mediaUrl } from '../lib/api.js';
import { errorMessage, fieldErrors } from '../lib/errors.js';
import { ACCEPTED_IMAGES, uploadImage } from '../lib/upload.js';
import { firstName, monthYear, plural } from '../lib/format.js';
import { Avatar, EmptyState, ErrorCard, Menu, Modal, PageSpinner, RichText, Spinner } from '../components/ui.jsx';
import Composer from '../components/Composer.jsx';
import FollowButton from '../components/FollowButton.jsx';
import PostList from '../components/PostList.jsx';
import UserRow from '../components/UserRow.jsx';
import { NotFoundPage } from './MiscPages.jsx';

/** Upload a new avatar/cover, or remove it. */
function usePhotoUpdater(kind) {
  const toast = useToast();
  const input = useRef(null);
  const [busy, setBusy] = useState(false);
  const [updateProfile] = useMutation(UPDATE_PROFILE);
  const label = kind === 'avatar' ? 'Profile picture' : 'Cover photo';

  const run = async (fn) => {
    setBusy(true);
    try {
      await fn();
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const onFile = (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    run(async () => {
      const { id } = await uploadImage(file);
      await updateProfile({ variables: { input: { [`${kind}Id`]: id } } });
      toast.success(`${label} updated`);
    });
  };

  const remove = () =>
    run(async () => {
      const key = kind === 'avatar' ? 'removeAvatar' : 'removeCover';
      await updateProfile({ variables: { input: { [key]: true } } });
      toast.success(`${label} removed`);
    });

  const picker = <input ref={input} type="file" accept={ACCEPTED_IMAGES} hidden onChange={onFile} />;
  return { busy, pick: () => input.current?.click(), remove, picker };
}

function EditProfileDialog({ user, onClose }) {
  const toast = useToast();
  const [name, setName] = useState(user.name);
  const [bio, setBio] = useState(user.bio);
  const [errors, setErrors] = useState({});
  const [updateProfile, { loading }] = useMutation(UPDATE_PROFILE);

  const submit = async (e) => {
    e.preventDefault();
    try {
      await updateProfile({ variables: { input: { name, bio } } });
      toast.success('Profile updated');
      onClose();
    } catch (err) {
      const fields = fieldErrors(err);
      setErrors(Object.keys(fields).length ? fields : { general: errorMessage(err) });
    }
  };

  return (
    <Modal title="Edit profile" onClose={onClose} width={500}>
      <form onSubmit={submit} className="stack">
        <label className="label">
          Name
          <input className="input" value={name} onChange={(e) => setName(e.target.value)} maxLength={60} autoFocus />
          {errors.name && <span className="field-error">{errors.name}</span>}
        </label>
        <label className="label">
          Bio
          <textarea className="input" rows={3} value={bio} onChange={(e) => setBio(e.target.value)} maxLength={300} placeholder="Describe who you are" />
          <span className="char-count">{bio.length}/300</span>
          {errors.bio && <span className="field-error">{errors.bio}</span>}
        </label>
        {errors.general && <div className="form-error">{errors.general}</div>}
        <div className="row-end">
          <button type="button" className="btn btn-ghost" onClick={onClose}>
            Cancel
          </button>
          <button type="submit" className="btn btn-primary" disabled={loading || !name.trim()}>
            {loading ? <Spinner size={18} /> : 'Save'}
          </button>
        </div>
      </form>
    </Modal>
  );
}

function ProfileHeader({ user }) {
  const [editing, setEditing] = useState(false);
  const cover = usePhotoUpdater('cover');
  const avatar = usePhotoUpdater('avatar');
  const coverUrl = mediaUrl(user.coverUrl);

  return (
    <section className="profile-header card">
      <div className="cover" style={coverUrl ? undefined : { background: 'var(--cover-gradient)' }}>
        {coverUrl && <img src={coverUrl} alt="" />}
        {cover.busy && <div className="photo-busy"><Spinner /></div>}
        {user.isMe && (
          <div className="cover-actions">
            {cover.picker}
            <Menu
              trigger={(props) => (
                <button type="button" className="btn btn-white" {...props}>
                  <Camera size={18} /> <span className="hide-sm">{coverUrl ? 'Edit cover photo' : 'Add cover photo'}</span>
                </button>
              )}
              items={[
                { label: 'Upload photo', icon: <Upload size={18} />, onClick: cover.pick },
                coverUrl && { label: 'Remove', icon: <Trash size={18} />, danger: true, onClick: cover.remove },
              ]}
            />
          </div>
        )}
      </div>

      <div className="profile-bar">
        <div className="profile-avatar">
          <Avatar user={user} size={168} link={false} ring />
          {avatar.busy && <div className="photo-busy round"><Spinner /></div>}
          {user.isMe && (
            <div className="avatar-edit">
              {avatar.picker}
              <Menu
                align="left"
                trigger={(props) => (
                  <button type="button" className="icon-btn filled" aria-label="Update profile picture" {...props}>
                    <Camera size={20} />
                  </button>
                )}
                items={[
                  { label: 'Upload photo', icon: <Upload size={18} />, onClick: avatar.pick },
                  user.avatarUrl && { label: 'Remove', icon: <Trash size={18} />, danger: true, onClick: avatar.remove },
                ]}
              />
            </div>
          )}
        </div>
        <div className="profile-id">
          <h1>{user.name}</h1>
          <div className="muted">
            @{user.username}
            {user.followsMe && <span className="badge">Follows you</span>}
          </div>
          <div className="profile-counts">
            <Link to={`/u/${user.username}/followers`}>
              <strong>{user.followerCount.toLocaleString()}</strong> {user.followerCount === 1 ? 'follower' : 'followers'}
            </Link>
            <span aria-hidden="true">·</span>
            <Link to={`/u/${user.username}/following`}>
              <strong>{user.followingCount.toLocaleString()}</strong> following
            </Link>
          </div>
        </div>
        <div className="profile-actions">
          {user.isMe ? (
            <button type="button" className="btn btn-secondary" onClick={() => setEditing(true)}>
              <Pencil size={16} /> Edit profile
            </button>
          ) : (
            <FollowButton user={user} />
          )}
        </div>
      </div>

      <nav className="profile-tabs" aria-label="Profile sections">
        <NavLink to={`/u/${user.username}`} end className="ptab">
          Posts
        </NavLink>
        <NavLink to={`/u/${user.username}/followers`} className="ptab">
          Followers
        </NavLink>
        <NavLink to={`/u/${user.username}/following`} className="ptab">
          Following
        </NavLink>
      </nav>
      {editing && <EditProfileDialog user={user} onClose={() => setEditing(false)} />}
    </section>
  );
}

function IntroCard({ user }) {
  return (
    <div className="card intro">
      <h2>Intro</h2>
      {user.bio ? (
        <p className="intro-bio">
          <RichText text={user.bio} />
        </p>
      ) : (
        user.isMe && <p className="muted small center-text">Add a bio so people know who you are.</p>
      )}
      <ul className="intro-list">
        <li>
          <Users size={20} /> Followed by {plural(user.followerCount, 'person', 'people')}
        </li>
        <li>
          <CalendarDays size={20} /> Joined {monthYear(user.createdAt)}
        </li>
        {user.isMe && user.email && (
          <li>
            <Mail size={20} /> {user.email} <span className="muted small">(only you)</span>
          </li>
        )}
      </ul>
    </div>
  );
}

function PeopleTab({ user, kind }) {
  const query = kind === 'followers' ? FOLLOWERS : FOLLOWING;
  const { data, loading, error, fetchMore, refetch } = useQuery(query, {
    variables: { username: user.username },
    fetchPolicy: 'cache-and-network',
    nextFetchPolicy: 'cache-first',
  });
  const [more, setMore] = useState(false);
  const page = data?.[kind];

  if (!page && loading) return <PageSpinner />;
  if (!page) return <ErrorCard message={errorMessage(error)} onRetry={refetch} />;
  const title = kind === 'followers' ? 'Followers' : 'Following';
  return (
    <div className="card people-card">
      <h2>{title}</h2>
      {page.users.length === 0 ? (
        <p className="muted">
          {kind === 'followers'
            ? user.isMe
              ? 'No one follows you yet. Share a post to get noticed!'
              : `No one follows ${firstName(user.name)} yet.`
            : user.isMe
              ? "You aren't following anyone yet."
              : `${firstName(user.name)} isn't following anyone yet.`}
        </p>
      ) : (
        <div className="people-grid">
          {page.users.map((u) => (
            <UserRow key={u.id} user={u} size={56} showBio />
          ))}
        </div>
      )}
      {page.nextCursor && (
        <button
          type="button"
          className="btn btn-secondary btn-block"
          disabled={more}
          onClick={async () => {
            setMore(true);
            try {
              await fetchMore({ variables: { cursor: page.nextCursor } });
            } finally {
              setMore(false);
            }
          }}
        >
          {more ? <Spinner size={18} /> : 'Show more'}
        </button>
      )}
    </div>
  );
}

export default function ProfilePage() {
  const { username, tab } = useParams();
  const { data, loading, error, refetch } = useQuery(PROFILE, {
    variables: { username },
    fetchPolicy: 'cache-and-network',
    nextFetchPolicy: 'cache-first',
  });
  const user = data?.user;

  if (!data && loading) return <PageSpinner />;
  if (!data && error) {
    return (
      <div className="narrow">
        <ErrorCard message={errorMessage(error)} onRetry={refetch} />
      </div>
    );
  }
  if (!user || (tab && tab !== 'followers' && tab !== 'following')) return <NotFoundPage />;

  return (
    <div className="profile-page">
      <ProfileHeader user={user} />
      <div className="profile-body">
        {tab ? (
          <PeopleTab key={tab} user={user} kind={tab} />
        ) : (
          <div className="profile-columns">
            <div className="profile-side">
              <IntroCard user={user} />
            </div>
            <div className="profile-posts">
              {user.isMe && <Composer />}
              <PostList
                query={USER_POSTS}
                field="userPosts"
                variables={{ username: user.username }}
                empty={
                  <EmptyState title="No posts yet">
                    {user.isMe ? 'Share your first post with the people who follow you.' : `${firstName(user.name)} hasn't posted anything yet.`}
                  </EmptyState>
                }
              />
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
