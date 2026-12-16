import { Link } from 'react-router';
import { Compass, Newspaper } from 'lucide-react';

import { EXPLORE, FEED } from '../graphql.js';
import Composer from '../components/Composer.jsx';
import PostList from '../components/PostList.jsx';
import { LeftSidebar, RightSidebar } from '../components/Sidebars.jsx';
import { EmptyState } from '../components/ui.jsx';

function ThreeColumn({ children }) {
  return (
    <div className="three-col">
      <LeftSidebar />
      <div className="feed-col">{children}</div>
      <RightSidebar />
    </div>
  );
}

export function HomePage() {
  return (
    <ThreeColumn>
      <Composer />
      <PostList
        query={FEED}
        field="feed"
        empty={
          <EmptyState icon={<Newspaper size={32} />} title="Your feed is quiet">
            Posts from you and the people you follow show up here. Find people in{' '}
            <Link to="/explore" className="link">
              Explore
            </Link>{' '}
            or under <strong>People you may know</strong>.
          </EmptyState>
        }
      />
    </ThreeColumn>
  );
}

export function ExplorePage() {
  return (
    <ThreeColumn>
      <div className="card page-head">
        <span className="nav-icon c-violet">
          <Compass size={22} />
        </span>
        <div>
          <h1>Explore</h1>
          <p className="muted small">The latest posts from everyone on Pingle. Follow people to see them in your feed.</p>
        </div>
      </div>
      <PostList
        query={EXPLORE}
        field="explore"
        empty={<EmptyState icon={<Compass size={32} />} title="Nothing here yet">Be the first to post something!</EmptyState>}
      />
    </ThreeColumn>
  );
}
