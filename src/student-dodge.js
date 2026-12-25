// Keeps students out of the way of a ridden vehicle.
// Distances in metres, speeds in m/s, times in seconds.
const WARNING = 1.2;         // How far ahead in time a vehicle's path is swept.
export const MARGIN = 0.45;
const MOVING = 0.5;          // A slower vehicle is walked round, not jumped from.
const JUMP_SPEED = 4.5;
export const JUMP_TIME = 0.45;
const JUMP_HEIGHT = 0.3;

// `offset` below is { ox, oz, jump }: how far a student has left their own spot, and
// the time since the last jump began, JUMP_TIME or more when on the ground.
export function createDodger() {
  // Vehicle for this step: forward (fx, fz), right (-fz, fx), swept from back to front.
  const car = { on: false, moving: false, x: 0, z: 0, fx: 0, fz: -1, speed: 0, hu: 0, hv: 0, back: 0, front: 0 };

  function read(vehicle) {
    car.on = !!vehicle;
    if (!vehicle) return;
    const { x, z, heading, speed, hu, hv } = vehicle;
    car.x = x;
    car.z = z;
    car.fx = -Math.sin(heading);
    car.fz = -Math.cos(heading);
    car.speed = speed;
    car.moving = Math.abs(speed) >= MOVING;
    car.hu = hu;
    car.hv = hv;
    car.back = Math.min(0, speed * WARNING) - hv - MARGIN;
    car.front = Math.max(0, speed * WARNING) + hv + MARGIN;
  }

  function swept(x, z) {
    if (!car.on) return false;
    const dx = x - car.x, dz = z - car.z;
    const along = dx * car.fx + dz * car.fz;
    return Math.abs(dz * car.fx - dx * car.fz) < car.hu + MARGIN && along > car.back && along < car.front;
  }

  // Jumps out of the vehicle's path by the nearer free side.
  function dodge(student, offset, dt, canStand) {
    const dx = student.x - car.x, dz = student.z - car.z;
    const along = dx * car.fx + dz * car.fz;
    const across = dz * car.fx - dx * car.fz;
    const near = across < 0 ? -1 : 1;
    for (let i = 0; i < 2; i++) {
      const move = (i ? -near : near) * (car.hu + MARGIN + 0.05) - across;
      const mx = -car.fz * move, mz = car.fx * move;
      if (!canStand(student.x + mx, student.z + mz) || !canStand(student.x + mx / 2, student.z + mz / 2)) continue;
      // Quick enough to be clear before the bumper arrives. No hurry once it has gone by.
      const ahead = along * Math.sign(car.speed);
      const time = car.moving && ahead > -car.hv ? Math.max(0, ahead - car.hv - MARGIN) / Math.abs(car.speed) : Infinity;
      const pace = Math.max(JUMP_SPEED, Math.abs(move) / Math.max(time, dt));
      const k = Math.min(1, pace * dt / (Math.abs(move) || 1));
      offset.ox += mx * k;
      offset.oz += mz * k;
      if (car.moving && offset.jump >= JUMP_TIME) offset.jump = 0;
      return;
    }
  }

  // Runs the jump clock and lifts the feet.
  function leap(student, offset, dt) {
    offset.jump = Math.min(JUMP_TIME, offset.jump + dt);
    student.lift = offset.jump < JUMP_TIME ? JUMP_HEIGHT * Math.sin(Math.PI * offset.jump / JUMP_TIME) : 0;
  }

  return { car, read, swept, dodge, leap };
}
