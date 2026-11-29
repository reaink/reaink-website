import rawHomeData from '@/data/home.json';
import type { IconName } from '@/lib/icons';

export interface HomeSection {
  title: string;
  href?: string;
  linkLabel?: string;
  external?: boolean;
}

export interface HomeProject {
  name: string;
  desc: string;
  tags: string[];
  stars: string;
  forks: string;
  color: string;
  initial: string;
  url: string;
  logo?: string;
  repository: string;
}

export interface HomeGitHubOwner {
  login: string;
  type: 'user' | 'org';
}

export interface HomeGitHubConfig {
  username: string;
  projectCountFallback: number;
  owners: HomeGitHubOwner[];
  featuredRepositories: string[];
  projectRepositories: string[];
}

export interface HomeSocialConfig {
  twitterUsername: string;
}

export interface HomeHeroAction {
  label: string;
  href: string;
  external?: boolean;
  icon?: IconName;
}

export interface HomeHero {
  name: string;
  location: string;
  intro: string;
  now: string;
  actions: HomeHeroAction[];
}

export interface HomeBrand {
  name: string;
  logo: {
    icon: IconName;
    imageSrc?: string;
    alt?: string;
  };
}

export interface HomeData {
  brand: HomeBrand;
  hero: HomeHero;
  sections: {
    projects: HomeSection;
    posts: HomeSection;
  };
  github: HomeGitHubConfig;
  social: HomeSocialConfig;
  projects: HomeProject[];
}

export interface SerializedPost {
  id: string;
  title: string;
  date?: string;
  categories: string[];
  tags: string[];
  readingMinutes: number;
}

export const homeData = rawHomeData as HomeData;

export function readingTime(body: string) {
  return Math.max(1, Math.round(body.replace(/\s/g, '').length / 400));
}

export function serializePosts<T extends { id: string; data: { title: string; date?: Date; categories: string[]; tags: string[] }; body?: string }>(posts: T[]): SerializedPost[] {
  return posts.map((post) => ({
    id: post.id,
    title: post.data.title,
    date: post.data.date?.toISOString(),
    categories: post.data.categories,
    tags: post.data.tags,
    readingMinutes: readingTime(post.body ?? ''),
  }));
}

export function getTagHref(tag: string) {
  return `/blogs/tags/${encodeURIComponent(tag)}`;
}

export function getCategoryHref(category: string) {
  return `/blogs/categories/${encodeURIComponent(category)}`;
}

export function selectProjectsByRepositories(projects: HomeProject[], repositories: string[]) {
  const repositorySet = new Set(repositories.map((repository) => repository.toLowerCase()));

  return projects.filter((project) => repositorySet.has(project.repository.toLowerCase()));
}
