import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { collegeSeal } from './coach.js';
import { pipe } from './loft.js';
import { canvasTexture, makeCanvas } from './textures.js';

// A made-up student card. It carries no real name, number or photograph.
function cardFace() {
  const canvas = makeCanvas(256, 384), ctx = canvas.getContext('2d');
  ctx.fillStyle = '#f7f8f5';
  ctx.fillRect(0, 0, 256, 384);
  ctx.fillStyle = '#164a86';
  ctx.fillRect(0, 0, 256, 96);
  ctx.save();
  ctx.translate(44, 48);
  ctx.scale(0.36, 0.36);
  collegeSeal(ctx);
  ctx.restore();
  ctx.fillStyle = '#ffffff';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.font = 'bold 27px Arial';
  ctx.fillText('SAVEETHA', 88, 34);
  ctx.font = 'bold 14px Arial';
  ctx.fillText('ENGINEERING', 88, 58);
  ctx.fillText('COLLEGE', 88, 76);
  ctx.fillStyle = '#c4d5e4';
  ctx.fillRect(72, 118, 112, 130);
  ctx.fillStyle = '#41566c';
  ctx.beginPath();
  ctx.arc(128, 168, 27, 0, 7);
  ctx.fill();
  ctx.beginPath();
  ctx.ellipse(128, 249, 48, 44, 0, Math.PI, 2 * Math.PI);
  ctx.fill();
  ctx.fillStyle = '#164a86';
  ctx.textAlign = 'center';
  ctx.font = 'bold 32px Arial';
  ctx.fillText('STUDENT', 128, 280);
  ctx.fillStyle = '#26323d';
  for (let i = 0, x = 48; x < 206; i++, x += 4 + (i * 7) % 5) ctx.fillRect(x, 312, 1 + (i * 5) % 3, 40);
  return canvasTexture(canvas, { repeat: false });
}

// Hangs the card on its lanyard round the neck of an avatar.
export function wearIdCard(avatar) {
  const group = new THREE.Group();
  group.name = 'id-card';
  const neck = [[0, 0.505, 0.082], [0.07, 0.505, 0.045], [0.098, 0.47, -0.03], [0.075, 0.38, -0.118], [0.03, 0.25, -0.143], [0, 0.205, -0.148],
    [-0.03, 0.25, -0.143], [-0.075, 0.38, -0.118], [-0.098, 0.47, -0.03], [-0.07, 0.505, 0.045], [0, 0.505, 0.082]];
  const holder = new THREE.BoxGeometry(0.092, 0.134, 0.006).translate(0, 0.132, -0.152);
  const ribbon = new THREE.MeshStandardMaterial({ color: '#1b58a4', roughness: 0.7 });
  const print = new THREE.MeshStandardMaterial({ map: typeof document === 'undefined' ? null : cardFace(), roughness: 0.35 });
  group.add(
    new THREE.Mesh(mergeGeometries([pipe(neck, 0.0075, 6, 60), holder]), ribbon),
    new THREE.Mesh(new THREE.PlaneGeometry(0.084, 0.126).rotateY(Math.PI).translate(0, 0.132, -0.1555), print),
  );
  avatar.torso.add(group);
}
