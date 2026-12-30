// How the cover panels fly: out of the air around the dome, over into place, and into their frames, one after another.
// Every panel could come in 62 ways. PATHS holds the one it takes, one letter each, picked by scripts/flights.mjs so
// that no two panels touch on the way. Run that again after changing anything here.
import { Euler, Matrix4, Quaternion, Vector3 } from 'three';
import { hash, smooth } from './curves';
import type { PieceData } from './pieces';

/** Within the cladding, 0 to 1: how long one panel is in the air, and when the last one lands. */
export const FLIGHT = 0.2;
export const LAST = 0.8;
export const WAYS = '0123456789abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ';
const PATHS = 'jm5Vzjcrzb6XLMjdptRVYftWD2QQxv7IWtWYXdCKKv0OEnrdMs2gZMvonVNaQYL0zRItl57PnVnr83O4Uto4RYTFwDUwGOaLsAuNlRziB';

/** When each panel sets off: ring by ring from the deck, sweeping round each ring towards the viewer. */
export function takeOffs(pieces: PieceData[]) {
  const back = pieces.map((p) => Math.abs(Math.atan2(p.centroid[0], p.centroid[2])));
  return pieces.map((p, i) => {
    const before = pieces.filter((q, j) => q.ring < p.ring || (q.ring === p.ring && back[j] > back[i])).length;
    return (before / pieces.length) * (LAST - FLIGHT);
  });
}

export class Flight {
  private home = new Vector3();
  private seat = new Quaternion();
  private loose = new Quaternion();
  private normal: Vector3;
  private from: { out: number; aside: number; near: number; up: number; ceiling: number };

  /** `front`: the panel ends up on the side that faces the camera. */
  constructor(piece: PieceData, front: boolean, way = WAYS.indexOf(PATHS[piece.index])) {
    const roll = (k: number) => hash(piece.index, k + way * 16);
    new Matrix4().fromArray(piece.rest).decompose(this.home, this.seat, new Vector3());
    this.normal = new Vector3(...piece.normal);
    // In the air a panel turns its outside to the camera.
    this.loose.setFromEuler(new Euler((roll(1) - 0.5) * 1.1, (roll(2) - 0.5) * 1.3, (roll(3) - 0.5) * 2.6));
    this.from = {
      out: 1.2 + roll(4) * 1.1,
      aside: (roll(9) - 0.5) * (0.9 + 2.4 * piece.normal[1]),
      // The crown can also come from behind.
      near: (front ? roll(7) * 1.4 : 0) - Math.max(0, piece.normal[1] - 0.6) * roll(10) * 3,
      up: 0.3 + roll(5) * 0.75,
      ceiling: 1.42 + roll(6) * 0.5,
    };
  }

  /** `t`: 0 in the air, 1 in its frame. Writes where the panel is and how it is turned; returns its size, 0 to 1. */
  at(t: number, position: Vector3, turn: Quaternion) {
    const { home, from } = this;
    const away = Math.pow(1 - t, 3);
    const press = t > 0.86 ? Math.sin(((t - 0.86) / 0.14) * Math.PI) * 0.012 : 0;
    turn.slerpQuaternions(this.loose, this.seat, smooth(0.14, 0.92, t));
    position.copy(home).addScaledVector(this.normal, away * from.out + press);
    position.x += away * from.aside;
    position.z += away * from.near;
    // However far up they come from, they stay out of the words in the sky.
    const free = from.ceiling - home.y;
    position.y = home.y + free * (1 - Math.exp(-(position.y - home.y + away * from.up) / free));
    return smooth(0, 0.3, t);
  }
}
