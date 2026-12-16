import { BrowserRouter, Route, Routes } from 'react-router';

import { AppLayout, GuestLayout } from './components/Layout.jsx';
import { LoginPage, RegisterPage } from './pages/AuthPages.jsx';
import { ExplorePage, HomePage } from './pages/FeedPages.jsx';
import ProfilePage from './pages/ProfilePage.jsx';
import { NotFoundPage, PostPage, SearchPage } from './pages/MiscPages.jsx';

export default function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route element={<GuestLayout />}>
          <Route path="/login" element={<LoginPage />} />
          <Route path="/register" element={<RegisterPage />} />
        </Route>
        <Route element={<AppLayout />}>
          <Route index element={<HomePage />} />
          <Route path="/explore" element={<ExplorePage />} />
          <Route path="/u/:username/:tab?" element={<ProfilePage />} />
          <Route path="/posts/:id" element={<PostPage />} />
          <Route path="/search" element={<SearchPage />} />
          <Route path="*" element={<NotFoundPage />} />
        </Route>
      </Routes>
    </BrowserRouter>
  );
}
