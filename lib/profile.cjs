'use strict';
// Compare stable profile identifiers. A display name can belong to multiple people.
function profileKey(input) {
  const value = String(input || '').trim();
  if (!value) return '';
  let id = value;
  if (/^(?:https?:|(?:www|web|m)\.|facebook\.com\/|\/)/i.test(value)) {
    let url;
    try {
      url = new URL(
        value.replace(/^((?:www|web|m)\.|facebook\.com\/)/, 'https://$1'),
        'https://www.facebook.com/'
      );
    } catch {
      return '';
    }
    if (
      !['www.facebook.com', 'web.facebook.com', 'm.facebook.com', 'facebook.com'].includes(url.hostname) ||
      url.protocol !== 'https:' || url.port || url.username || url.password
    )
      return '';
    const slug = url.pathname.replace(/^\/|\/$/g, '');
    id =
      slug === 'profile.php'
        ? url.searchParams.get('id')
        : slug.match(/^(?:groups\/[^/]+\/user|people\/[^/]+)\/(\d+)$/)?.[1] || slug;
  }
  if (
    !id ||
    !/^[\w.]{3,100}$/.test(id) ||
    /^(?:groups|profile\.php|me|settings|login|home|photos|watch|reel|marketplace|events|stories|pages|friends|help|notifications|feed|\.+)$/i.test(
      id
    )
  )
    return '';
  return id.toLowerCase();
}
function requireProfile(input) {
  const key = profileKey(input);
  if (!key) throw Error('Vào Lịch đăng, lưu đường dẫn trang cá nhân hoặc ID Facebook để đối chiếu người đăng.');
  return key;
}

// The prefix cannot collide with a Facebook group ID. Derive the URL locally.
function personalDestination(input) {
  const key = requireProfile(input);
  const route = /^\d+$/.test(key) ? 'profile.php?id=' + key : key + '/';
  return {
    kind: 'profile',
    id: 'profile:' + key,
    name: 'Trang cá nhân của tôi',
    url: 'https://www.facebook.com/' + route,
  };
}
function isProfileHome(address, target) {
  try {
    const u = new URL(address);
    if (!['https://www.facebook.com', 'https://web.facebook.com'].includes(u.origin) ||
        u.username || u.password || !/^\/[\w.]+\/?$/.test(u.pathname)) return false;
    if (u.pathname === '/profile.php' && u.searchParams.getAll('id').length !== 1) return false;
    if (['story_fbid', 'sk', 'fbid', 'post_id'].some(k => u.searchParams.has(k))) return false;
    return personalDestination(address).id === target.id;
  } catch {
    return false;
  }
}
module.exports = { profileKey, requireProfile, personalDestination, isProfileHome };
