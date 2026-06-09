import {
  createRootRoute,
  createRoute,
  createRouter,
} from '@tanstack/react-router';
import { Layout } from './components/Layout';
import { ReportsList } from './components/ReportsList';
import { ReportDetail } from './components/ReportDetail';
import { ArticlesList } from './components/ArticlesList';
import { ArticleDetail } from './components/ArticleDetail';

const rootRoute = createRootRoute({
  component: Layout,
});

const indexRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/',
  component: ReportsList,
});

const reportDetailRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/reports/$filename',
  component: ReportDetail,
});

const articlesRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/articles',
  component: ArticlesList,
});

const articleDetailRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/articles/$articleId',
  component: ArticleDetail,
});

const routeTree = rootRoute.addChildren([
  indexRoute,
  reportDetailRoute,
  articlesRoute,
  articleDetailRoute,
]);

export const router = createRouter({
  routeTree,
});

declare module '@tanstack/react-router' {
  interface Register {
    router: typeof router;
  }
}
