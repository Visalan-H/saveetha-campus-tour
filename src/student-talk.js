import * as THREE from 'three';

const line = (ta, say, en) => ({ ta, say, en });

export const STUDENT_LINES = [
  line('என் அட்டெண்டன்ஸும் ஃபோன் பேட்டரியும் ஒண்ணு. ரெண்டுமே கம்மி!', 'En attendance-um phone battery-um onnu. Rendume kammi!', 'My attendance is like my phone battery. Both are low!'),
  line('அட்டெண்டன்ஸ் எடுக்கும்போது மட்டும் தான் என் குரல் சத்தமா வரும்.', 'Attendance edukkumbodhu mattum dhaan en kural sathamaa varum.', 'I am only this loud during the roll call.'),
  line('அசைன்மென்ட் நாளைக்கு தானே? அப்போ நாளைக்கே ஆரம்பிக்கிறேன்.', 'Assignment naalaikku dhaane? Appo naalaikke aarambikkiren.', 'The assignment is due tomorrow? Great, I start tomorrow.'),
  line('அசைன்மென்ட் கடைசி பக்கத்துல என் கையெழுத்து ஓடியே போயிடுச்சு.', 'Assignment kadaisi pakkathula en kaiyezhuthu odiye poyiduchu.', 'By the last page of my assignment, my handwriting ran away.'),
  line('சமோசா வாசனை வந்தா என் கால் தானா கேன்டீனுக்கு போகுது.', 'Samosa vaasanai vandhaa en kaal thaanaa canteen-ku pogudhu.', 'One whiff of samosa and my feet walk to the canteen.'),
  line('ஒரு டீ தான்னு சொன்னேன். இது மூணாவது ஒரு டீ.', 'Oru tea dhaan-nu sonnen. Idhu moonaavadhu oru tea.', 'I said just one tea. This is my third just one.'),
  line('என் ஃப்ரெண்ட் ஒரு வாய் தான் கேட்டாங்க. இப்போ பிளேட் காலி!', 'En friend oru vaai dhaan kettaanga. Ippo plate kaali!', 'My friend asked for one bite. Now the plate is empty!'),
  line('நான் ஓடுனா பஸ்ஸும் ஓடுது. எங்களுக்குள்ள என்ன போட்டின்னு தெரியல!', 'Naan odunaa bus-um odudhu. Engalukkulla enna potti-nu theriyala!', 'When I run, the bus runs too. Why are we racing?'),
  line('பஸ்ல ஜன்னல் சீட் கிடைச்சா, லாட்டரி அடிச்ச மாதிரி!', 'Bus-la jannal seat kedaichaa, lottery adicha maadhiri!', 'A window seat on the bus feels like winning the lottery!'),
  line('இன்னும் கொஞ்சம் வெயில்ல நின்னா நானே தோசை ஆயிடுவேன்.', 'Innum konjam veyil-la ninnaa naane dosai aayiduven.', 'One more minute in this sun and I become a dosa.'),
  line('இந்த வெயிலுக்கு நிழல் தான் என் பெஸ்ட் ஃப்ரெண்ட்.', 'Indha veyil-ukku nizhal dhaan en best friend.', 'In this heat, shade is my best friend.'),
  line('எக்ஸாம் ஹால்ல ஃபேன் சத்தம் மட்டும் தான் மனசுல ஏறுது.', 'Exam hall-la fan satham mattum dhaan manasula erudhu.', 'In the exam hall, only the fan noise stays in my head.'),
  line('நைட் ஃபுல்லா படிச்சேன். கேள்வி எல்லாம் வேற சப்ஜெக்ட் மாதிரி இருக்கு.', 'Night full-a padichen. Kelvi ellaam vera subject maadhiri irukku.', 'I studied all night. The questions picked another subject.'),
  line('ப்ராஜெக்ட் என் லேப்டாப்ல ஓடும். டெமோல மட்டும் வெக்கப்படும்.', 'Project en laptop-la odum. Demo-la mattum vekkappadum.', 'My project runs on my laptop. At demos it gets shy.'),
  line('டெமோ வொர்க் ஆயிடுச்சு! ஏன்னு எனக்கே தெரியல.', 'Demo work aayiduchu! Yen-nu enakke theriyala.', 'The demo worked! Even I do not know why.'),
  line('ஒரு எரர் சரி பண்ணேன். பத்து புது எரர் பார்ட்டிக்கு வந்துடுச்சு!', 'Oru error sari pannen. Pathu pudhu error party-ku vandhuduchu!', 'I fixed one error. Ten new ones joined the party!'),
];

const REACH = 2.6;
// Metres the held student may drift past reach, and how much closer another must be to take over.
const KEEP = .3;
const SWITCH = .4;
// Pixels kept from the canvas edges and above the head.
const EDGE = 8;
const GAP = 10;
const ABOVE_HEAD = .3; // metres

// A step of 5 shares no factor with 16, so turns walk through every line.
export const pickLine = (id, turn) => STUDENT_LINES[(id * 3 + turn * 5) % STUDENT_LINES.length];

const apart = (student, visitor) => Math.hypot(student.x - visitor.x, student.z - visitor.z);

export function nearestStudent(students, visitor, reach = REACH) {
  let best = null, closest = reach;
  if (!visitor) return best;
  for (let i = 0; i < students.length; i++) {
    const far = apart(students[i], visitor);
    if (far <= closest) {
      best = students[i];
      closest = far;
    }
  }
  return best;
}

export function createStudentTalk({ button, bubble, camera, canvas, headAt, onTalk }) {
  const tamil = bubble.querySelector('[lang="ta"]'), english = bubble.querySelector('[data-line="en"]');
  const head = new THREE.Vector3(), turns = new Map();
  let pick = null, speaker = null, left = 0, stale = false;
  let width = 0, height = 0, wide = 0, tall = 0, atX = null, atY = null;

  const show = (on) => bubble.classList.toggle('show', on);

  function hush() {
    speaker = null;
    show(false);
    tamil.textContent = english.textContent = '';
  }

  // Reads layout, so only after the text or the window changes.
  function measure() {
    width = bubble.offsetWidth;
    height = bubble.offsetHeight;
    wide = canvas.clientWidth;
    tall = canvas.clientHeight;
    stale = false;
  }

  function place() {
    if (stale) measure();
    headAt(speaker, head);
    head.y += ABOVE_HEAD;
    camera.updateMatrixWorld();
    head.applyMatrix4(camera.matrixWorldInverse);
    const ahead = head.z < -camera.near;
    show(ahead);
    if (!ahead) return;
    head.applyMatrix4(camera.projectionMatrix);
    const x = Math.round(Math.max(EDGE, Math.min((head.x + 1) / 2 * wide - width / 2, wide - width - EDGE)));
    const y = Math.round(Math.max(EDGE, Math.min((1 - head.y) / 2 * tall - height - GAP, tall - height - EDGE)));
    if (x === atX && y === atY) return;
    atX = x;
    atY = y;
    bubble.style.transform = `translate(${x}px, ${y}px)`;
  }

  function greet() {
    if (!pick) return;
    speaker = pick.id;
    const turn = turns.get(speaker) ?? 0;
    turns.set(speaker, turn + 1);
    const { ta, en } = pickLine(speaker, turn);
    tamil.textContent = ta;
    english.textContent = en;
    left = Math.max(3, Math.min(4.5, 1.8 + en.length * .045));
    measure();
    onTalk(speaker, left);
  }

  function choose(students, visitor) {
    const near = nearestStudent(students, visitor);
    if (!visitor || !students.includes(pick) || apart(pick, visitor) > REACH + KEEP) return near;
    return near && apart(near, visitor) < apart(pick, visitor) - SWITCH ? near : pick;
  }

  button.addEventListener('pointerdown', (e) => {
    if (e.button !== 0) return;
    e.preventDefault();
    greet();
  });
  button.addEventListener('click', (e) => { if (e.detail === 0) greet(); });
  window.addEventListener('keydown', (e) => {
    if (e.code !== 'KeyG' || e.repeat || e.altKey || e.ctrlKey || e.metaKey) return;
    if (e.target.closest?.('input,select,textarea,[contenteditable],dialog')) return;
    if (!pick) return;
    e.preventDefault();
    greet();
  });
  window.addEventListener('resize', () => { stale = true; });

  return {
    update(dt, students, visitor) {
      pick = choose(students, visitor);
      button.hidden = !pick;
      if (speaker === null) return;
      left -= dt;
      if (!visitor || left <= 0) hush();
      else place();
    },
    greet,
  };
}
