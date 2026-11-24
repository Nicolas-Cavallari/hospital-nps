import * as tvwallService from '../services/tvwall.service.js';

export async function get(_req, res) {
  res.set('Cache-Control', 'private, no-store');
  res.json(await tvwallService.getTvWall());
}
