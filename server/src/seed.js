import { pathToFileURL } from 'node:url';
import bcrypt from 'bcryptjs';
import { ActivityLog, Equipment, Loan, RefreshToken, User, WaitlistEntry } from './models/index.js';

const DAY = 24 * 60 * 60 * 1000;
const daysFromNow = (n) => {
  const d = new Date(Date.now() + n * DAY);
  d.setUTCHours(9, 0, 0, 0);
  return d;
};

// Development and exam seed only. Every demo account uses it.
export const DEMO_PASSWORD = 'pass1234';

// student1 and staff1 are the accounts the final exam names.
const USERS = [
  { name: 'Usman Tariq', username: 'student1', email: 'student1@cui.edu.pk', role: 'STUDENT' },
  { name: 'Nadia Hussain', username: 'staff1', email: 'staff1@cui.edu.pk', role: 'STAFF' },
  { name: 'Ayesha Admin', username: 'admin', email: 'admin@cui.edu.pk', role: 'ADMIN' },
  { name: 'Bilal Staff', username: 'staff', email: 'staff@cui.edu.pk', role: 'STAFF' },
  { name: 'Sana Staff', username: 'staff2', email: 'staff2@cui.edu.pk', role: 'STAFF' },
  { name: 'Ali Student', username: 'student', email: 'student@cui.edu.pk', role: 'STUDENT' },
  { name: 'Fatima Student', username: 'student2', email: 'student2@cui.edu.pk', role: 'STUDENT' },
  { name: 'Hamza Student', username: 'student3', email: 'student3@cui.edu.pk', role: 'STUDENT' },
];

const EQUIPMENT = [
  [
    'Digital Microscope',
    'Microscopy',
    10,
    'Bio Lab 1',
    '40x–1000x digital microscope with USB camera output.',
  ],
  [
    'Digital Multimeter',
    'Measurement',
    15,
    'Electronics Lab',
    'Auto-ranging DMM for voltage, current, resistance and continuity.',
  ],
  [
    'Oscilloscope',
    'Electronics',
    5,
    'Electronics Lab',
    '100 MHz, 2-channel digital storage oscilloscope.',
  ],
  [
    'Soldering Station',
    'Electronics',
    8,
    'Electronics Lab',
    'Temperature-controlled soldering station with stand and tips.',
  ],
  [
    'Arduino Uno Kit',
    'Robotics',
    20,
    'Embedded Lab',
    'Arduino Uno R3 with breadboard, sensors, jumpers and LEDs.',
  ],
  [
    'Raspberry Pi 4',
    'Computing',
    12,
    'Embedded Lab',
    '4 GB Raspberry Pi 4 with case, power supply and 32 GB SD card.',
  ],
  [
    'Function Generator',
    'Electronics',
    6,
    'Electronics Lab',
    'Arbitrary waveform generator up to 20 MHz.',
  ],
  [
    'Logic Analyzer',
    'Measurement',
    4,
    'Embedded Lab',
    '16-channel USB logic analyzer with protocol decoding.',
  ],
  [
    'DC Power Supply',
    'Electronics',
    7,
    'Electronics Lab',
    'Dual-output bench supply, 0–30 V / 0–5 A.',
  ],
  ['3D Printer', 'Computing', 2, 'Fab Lab', 'FDM printer, 220×220×250 mm build volume, PLA/PETG.'],
  [
    'Centrifuge',
    'Chemistry',
    3,
    'Chemistry Lab',
    'Benchtop centrifuge, up to 6000 RPM, 8 × 15 ml tubes.',
  ],
  ['pH Meter', 'Chemistry', 9, 'Chemistry Lab', 'Portable pH meter with temperature compensation.'],
  [
    'Robotic Arm Kit',
    'Robotics',
    3,
    'Robotics Lab',
    '6-DOF servo robotic arm kit with controller board.',
  ],
  [
    'Thermal Camera',
    'Measurement',
    1,
    'Physics Lab',
    '160×120 thermal imaging camera, −20 °C to 400 °C.',
  ],
  ['Spectrum Analyzer', 'Measurement', 2, 'Electronics Lab', '9 kHz – 3 GHz RF spectrum analyzer.'],
  ['LCR Meter', 'Measurement', 4, 'Electronics Lab', 'Handheld LCR meter, 100 Hz – 100 kHz test frequency.'],
  ['Vernier Caliper Set', 'Measurement', 20, 'Physics Lab', '150 mm digital caliper with case.'],
  ['Laser Distance Meter', 'Measurement', 6, 'Physics Lab', 'Laser rangefinder up to 60 m, ±2 mm.'],
  ['Hot Air Rework Station', 'Electronics', 3, 'Electronics Lab', 'SMD rework station, 100–480 °C.'],
  ['Breadboard Kit', 'Electronics', 30, 'Embedded Lab', '830-point breadboard with jumper wire set.'],
  ['Micro:bit Starter Kit', 'Robotics', 15, 'Embedded Lab', 'BBC micro:bit v2 with battery pack and sensors.'],
  ['Ultrasonic Sensor Pack', 'Robotics', 25, 'Robotics Lab', 'Pack of HC-SR04 ultrasonic distance sensors.'],
  ['Quadcopter Drone Kit', 'Robotics', 1, 'Robotics Lab', 'Programmable quadcopter with flight controller and spare props.'],
  ['Laptop (Core i7)', 'Computing', 8, 'IT Store', '16 GB RAM laptop with development tools installed.'],
  ['VR Headset', 'Computing', 2, 'Fab Lab', 'Standalone VR headset with two controllers.'],
  ['Analytical Balance', 'Chemistry', 3, 'Chemistry Lab', '0.1 mg readability analytical balance with draft shield.'],
  ['Hot Plate Stirrer', 'Chemistry', 5, 'Chemistry Lab', 'Magnetic hot plate stirrer up to 340 °C.'],
];

// [studentEmail, equipmentName, quantity, status, startOffsetDays, lengthDays, purpose]
const LOANS = [
  ['student@cui.edu.pk', 'Oscilloscope', 2, 'PENDING', 1, 5, 'Signals & Systems lab assignment'],
  ['student@cui.edu.pk', 'Arduino Uno Kit', 3, 'CONFIRMED', 0, 14, 'IoT semester project'],
  ['student@cui.edu.pk', 'Digital Multimeter', 1, 'COMPLETED', -20, 7, 'Circuit analysis practice'],
  ['student@cui.edu.pk', 'Thermal Camera', 1, 'CONFIRMED', 0, 3, 'Heat-loss survey for FYP'],
  ['student2@cui.edu.pk', 'Raspberry Pi 4', 2, 'PENDING', 2, 10, 'Edge AI prototype'],
  ['student2@cui.edu.pk', 'Digital Microscope', 1, 'CONFIRMED', 0, 7, 'Cell biology imaging'],
  ['student2@cui.edu.pk', 'Soldering Station', 2, 'CANCELLED', 3, 2, 'PCB assembly'],
  ['student2@cui.edu.pk', 'Robotic Arm Kit', 2, 'PENDING', 1, 14, 'Robotics competition'],
  ['student3@cui.edu.pk', '3D Printer', 1, 'CONFIRMED', 0, 4, 'Enclosure prototyping'],
  ['student3@cui.edu.pk', 'Logic Analyzer', 1, 'PENDING', 1, 3, 'I2C debugging'],
  ['student3@cui.edu.pk', 'Function Generator', 2, 'COMPLETED', -15, 5, 'Filter design lab'],
  // Confirmed and past its end date, so the staff insights page has an overdue loan to show.
  ['student3@cui.edu.pk', 'Hot Air Rework Station', 1, 'CONFIRMED', -10, 6, 'SMD rework practice'],
];

const ACTIVE = new Set(['PENDING', 'CONFIRMED']);
const ACTION = {
  CONFIRMED: 'LOAN_CONFIRMED',
  COMPLETED: 'LOAN_COMPLETED',
  CANCELLED: 'LOAN_CANCELLED',
};

// In production the Thermal Camera's only unit is lent out when the camera is first created,
// so the live demo also has an item with 0 left (and the Quadcopter Drone Kit has exactly 1).
const PRODUCTION_DEMO_LOANS = new Set(['Thermal Camera']);

// Production never wipes: it only inserts users and items that are missing (safe to rerun).
async function insertMissing(passwordHash) {
  let users = 0;
  let items = 0;
  let loans = 0;
  for (const u of USERS) {
    const r = await User.updateOne(
      { username: u.username },
      { $setOnInsert: { ...u, passwordHash } },
      { upsert: true },
    );
    users += r.upsertedCount;
  }
  for (const [name, category, total, location, description] of EQUIPMENT) {
    const demoLoan = PRODUCTION_DEMO_LOANS.has(name) && LOANS.find((l) => l[1] === name);
    const held = demoLoan ? demoLoan[2] : 0;
    const r = await Equipment.updateOne(
      { name },
      {
        $setOnInsert: {
          name,
          category,
          location,
          description,
          totalQuantity: total,
          availableQuantity: total - held,
          isActive: true,
        },
      },
      { upsert: true },
    );
    items += r.upsertedCount;
    // Only in the run that created the item, so a rerun never adds a second loan.
    if (r.upsertedCount && demoLoan) {
      const [email, , quantity, status, startOffset, length, purpose] = demoLoan;
      const student = await User.findOne({ email });
      await Loan.create({
        user: student._id,
        equipment: r.upsertedId,
        quantity,
        status,
        purpose,
        startDate: daysFromNow(startOffset),
        endDate: daysFromNow(startOffset + length),
      });
      loans += 1;
    }
  }
  return { users, items, loans };
}

// mode 'reset' (development and tests): wipe and reseed, so every run ends in the same state.
// mode 'insert-missing' (production): add what is missing, delete nothing.
export async function seed({ mode = 'reset' } = {}) {
  const passwordHash = await bcrypt.hash(DEMO_PASSWORD, 10);
  if (mode === 'insert-missing') return insertMissing(passwordHash);
  if (process.env.NODE_ENV === 'production') {
    throw new Error('Refusing to wipe data with NODE_ENV=production (use insert-missing mode)');
  }

  await Promise.all([
    ActivityLog.deleteMany({}),
    Loan.deleteMany({}),
    WaitlistEntry.deleteMany({}),
    RefreshToken.deleteMany({}),
    Equipment.deleteMany({}),
    User.deleteMany({}),
  ]);

  const users = {};
  for (const u of USERS) {
    users[u.email] = (await User.create({ ...u, passwordHash })).toObject();
  }

  const held = {};
  for (const [, name, qty, status] of LOANS) {
    if (ACTIVE.has(status)) held[name] = (held[name] ?? 0) + qty;
  }

  const equipment = {};
  for (const [name, category, total, location, description] of EQUIPMENT) {
    const doc = await Equipment.create({
      name,
      category,
      location,
      description,
      totalQuantity: total,
      availableQuantity: total - (held[name] ?? 0),
    });
    equipment[name] = { ...doc.toObject(), id: String(doc._id) };
  }

  const staff = users['staff@cui.edu.pk'];
  let minutesAgo = LOANS.length * 30;
  for (const [email, name, quantity, status, startOffset, length, purpose] of LOANS) {
    const createdAt = new Date(Date.now() - minutesAgo * 60 * 1000);
    minutesAgo -= 30;
    const student = users[email];
    const eq = equipment[name];
    const loan = await Loan.create({
      user: student._id,
      equipment: eq._id,
      quantity,
      status,
      purpose,
      startDate: daysFromNow(startOffset),
      endDate: daysFromNow(startOffset + length),
      createdAt,
    });
    const meta = { equipmentId: eq.id, equipmentName: name, quantity, studentName: student.name };
    await ActivityLog.create({
      actor: student._id,
      action: 'LOAN_CREATED',
      entity: 'Loan',
      entityId: String(loan._id),
      meta,
      createdAt,
    });
    if (status !== 'PENDING') {
      const actor = status === 'CANCELLED' ? student : staff;
      await ActivityLog.create({
        actor: actor._id,
        action: ACTION[status],
        entity: 'Loan',
        entityId: String(loan._id),
        meta: { ...meta, to: status },
        createdAt: new Date(createdAt.getTime() + 10 * 60 * 1000),
      });
    }
  }

  return { users, equipment };
}

export async function clearEquipmentCache(redis) {
  let cursor = '0';
  do {
    const reply = await redis.scan(cursor, { MATCH: 'equipment:*', COUNT: 200 });
    cursor = reply.cursor;
    if (reply.keys.length) await redis.del(reply.keys);
  } while (cursor !== '0');
}

async function main() {
  const { connectDb, disconnectDb } = await import('./config/db.js');
  const { closeRedis, redis, waitForRedis } = await import('./config/redis.js');
  try {
    await connectDb();
    if (process.env.NODE_ENV === 'production') {
      const added = await seed({ mode: 'insert-missing' });
      console.log(
        `Production seed (nothing deleted): added ${added.users} users, ${added.items} items and ${added.loans} demo loans.`,
      );
    } else {
      const { users, equipment } = await seed();
      console.log(
        `Seeded ${Object.keys(users).length} users, ${Object.keys(equipment).length} equipment items, ${LOANS.length} loans.`,
      );
    }
    if (await waitForRedis()) await clearEquipmentCache(redis);
    console.log(`Demo password for every account: ${DEMO_PASSWORD}`);
  } finally {
    await disconnectDb();
    closeRedis();
  }
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch((err) => {
    console.error(err);
    process.exit(1);
  });
}
