import { test } from 'node:test';
import assert from 'node:assert/strict';
import { PerspectiveCamera } from 'three';
import { STUDENT_LINES, pickLine, nearestStudent, createStudentTalk } from '../src/student-talk.js';

const listeners = (target) => Object.assign(target, {
  on: {},
  addEventListener(type, fn) { this.on[type] = fn; },
});

const element = (more) => {
  const classes = new Set();
  return listeners({
    textContent: '', hidden: false, style: {},
    classList: {
      toggle: (name, on) => { if (on) classes.add(name); else classes.delete(name); },
      contains: (name) => classes.has(name),
    },
    ...more,
  });
};

const student = (id, x, z) => ({ id, x, y: 0, z });
const origin = { x: 0, z: 0 };

function setup() {
  globalThis.window = listeners({});
  const ta = element(), en = element();
  const bubble = element({
    offsetWidth: 200, offsetHeight: 80,
    querySelector: (selector) => selector === '[lang="ta"]' ? ta : en,
  });
  const button = element({ hidden: true });
  const canvas = { clientWidth: 800, clientHeight: 600 };
  const camera = new PerspectiveCamera(60, 800 / 600, .1, 100);
  camera.position.set(0, 1.6, 0);
  const students = [student(0, 0, -2)], talked = [];
  const talk = createStudentTalk({
    button, bubble, camera, canvas,
    headAt: (id, out) => {
      const s = students.find((one) => one.id === id);
      return out.set(s.x, 1.6, s.z);
    },
    onTalk: (id, seconds) => talked.push([id, seconds]),
  });
  const step = (dt = 1 / 60, visitor = origin) => talk.update(dt, students, visitor);
  const shown = () => bubble.classList.contains('show');
  const at = () => bubble.style.transform.match(/-?\d+(\.\d+)?/g).map(Number);
  return { talk, students, talked, button, bubble, ta, en, canvas, camera, step, shown, at };
}

const key = (more) => ({ code: 'KeyG', target: {}, preventDefault() {}, ...more });

test('student lines are complete and in the right scripts', () => {
  assert.equal(STUDENT_LINES.length, 16);
  assert.equal(new Set(STUDENT_LINES.map((line) => line.ta)).size, 16);
  for (const { ta, say, en } of STUDENT_LINES) {
    assert.match(ta, /[\u0b80-\u0bff]/);
    assert.match(say, /^[\x20-\x7e]+$/);
    assert.match(en, /^[\x20-\x7e]+$/);
  }
});

test('one student hears every line before a repeat and never twice running', () => {
  for (const id of [0, 3, 24]) {
    const lines = Array.from({ length: 33 }, (_, turn) => pickLine(id, turn));
    assert.equal(new Set(lines.slice(0, 16)).size, 16);
    lines.slice(1).forEach((line, i) => assert.notEqual(line, lines[i]));
  }
});

test('nearest student is the closest one within reach', () => {
  const students = [student(0, 2, 0), student(1, 0, 1), student(2, 5, 5)];
  assert.equal(nearestStudent(students, origin).id, 1);
  assert.equal(nearestStudent([student(0, 2.7, 0)], origin), null);
  assert.equal(nearestStudent([student(0, 2.7, 0)], origin, 3).id, 0);
  assert.equal(nearestStudent([], origin), null);
  assert.equal(nearestStudent(students, null), null);
});

test('the button shows only near a student', () => {
  const { students, button, step } = setup();
  step();
  assert.equal(button.hidden, false);
  students[0].z = -9;
  step();
  assert.equal(button.hidden, true);
  students[0].z = -2;
  step(.1, null);
  assert.equal(button.hidden, true);
  students.length = 0;
  step();
  assert.equal(button.hidden, true);
});

test('the pick does not flicker between two students', () => {
  const { talk, students, talked, step } = setup();
  students.push(student(1, 0, 2.2));
  step();
  students[1].z = 1.9;
  step();
  talk.greet();
  assert.equal(talked.at(-1)[0], 0);
  students[1].z = 1;
  step();
  talk.greet();
  assert.equal(talked.at(-1)[0], 1);
});

test('a greeting shows the line above the head, tells the mind and then goes', () => {
  const { talk, talked, ta, en, step, shown, at } = setup();
  talk.greet();
  assert.equal(talked.length, 0);
  step();
  talk.greet();
  const [id, seconds] = talked[0];
  assert.equal(id, 0);
  assert.ok(seconds >= 3 && seconds <= 4.5);
  assert.equal(ta.textContent, pickLine(0, 0).ta);
  assert.equal(en.textContent, pickLine(0, 0).en);
  step();
  assert.ok(shown());
  const [x, y] = at();
  assert.equal(x, 300);
  assert.ok(y + 80 < 300);
  step(seconds - .1);
  assert.ok(shown());
  step(.2);
  assert.ok(!shown());
  assert.equal(ta.textContent, '');
  assert.equal(en.textContent, '');
});

test('the next greeting to the same student is a different line', () => {
  const { talk, ta, step } = setup();
  step();
  talk.greet();
  const first = ta.textContent;
  talk.greet();
  assert.notEqual(ta.textContent, first);
});

test('the bubble hides behind the camera and stays inside the canvas', () => {
  const { talk, students, step, shown, at } = setup();
  step();
  talk.greet();
  students[0].z = 2;
  step();
  assert.ok(!shown());
  students[0].z = -2;
  students[0].x = -40;
  step();
  assert.ok(shown());
  assert.equal(at()[0], 8);
  students[0].x = 40;
  step();
  assert.equal(at()[0], 800 - 200 - 8);
  students[0].x = 0;
  students[0].z = -.2;
  step();
  assert.ok(at()[1] >= 8);
});

test('the bubble follows a resized window', () => {
  const { talk, canvas, camera, step, at } = setup();
  step();
  talk.greet();
  step();
  canvas.clientWidth = 400;
  camera.aspect = 400 / 600;
  camera.updateProjectionMatrix();
  window.on.resize();
  step();
  assert.equal(at()[0], 100);
});

test('a null visitor hides the bubble and blocks greetings', () => {
  const { talk, talked, button, ta, step, shown } = setup();
  step();
  talk.greet();
  step();
  step(.1, null);
  assert.equal(button.hidden, true);
  assert.ok(!shown());
  assert.equal(ta.textContent, '');
  talk.greet();
  assert.equal(talked.length, 1);
});

test('the button and the G key greet once each', () => {
  const { button, talked, step } = setup();
  step();
  button.on.pointerdown({ button: 0, preventDefault() {} });
  button.on.click({ detail: 1 });
  assert.equal(talked.length, 1);
  button.on.pointerdown({ button: 2, preventDefault() {} });
  button.on.click({ detail: 0 });
  assert.equal(talked.length, 2);
  window.on.keydown(key());
  assert.equal(talked.length, 3);
  for (const ignored of [{ code: 'KeyE' }, { repeat: true }, { ctrlKey: true }, { metaKey: true }, { altKey: true }, { target: { closest: () => ({}) } }]) {
    window.on.keydown(key(ignored));
  }
  assert.equal(talked.length, 3);
});
