export function getLandingPath(user) {
  return user?.role === 'tv_wall' ? '/tv-wall' : '/admin';
}
