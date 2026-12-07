const quality = new URLSearchParams(location.search).get('quality');
const imageVariants = new Map([['1440', 'qhd'], ['4k', 'uhd']]);
const imageVariant = imageVariants.get(quality);
if (imageVariant) {
  document.querySelectorAll(`img[data-${imageVariant}]`).forEach((image) => {
    const source = image.dataset[imageVariant];
    image.srcset = source + ' 1x';
    image.src = source;
  });
}

const envelope = document.querySelector('#envelope');
const invitation = document.querySelector('.invitation');
const seal = envelope.querySelector('.envelope-seal');

if (document.documentElement.classList.contains('has-envelope')) {
  invitation.inert = true;
  window.scrollTo({top: 0, behavior: 'instant'});
}

seal.addEventListener('click', async () => {
  seal.disabled = true;
  startMusic();
  envelope.classList.add('is-opening');
  invitation.classList.add('is-unfolding');
  await Promise.allSettled(envelope.getAnimations().map(animation => animation.finished));
  envelope.hidden = true;
  invitation.inert = false;
  document.documentElement.classList.remove('has-envelope');
  invitation.focus({preventScroll:true});
  const section = document.getElementById(location.hash.slice(1));
  if (section && section !== invitation) section.scrollIntoView({behavior:'instant'});
});

const looks = document.querySelector('.looks');
const gallery = document.querySelector('.gallery');
const looksStatus = document.querySelector('#looks-status');
const moreLooks = document.querySelector('#more-looks').content;
const originalLooks = [...looks.children, ...moreLooks.querySelectorAll('img')].map(image => ({
  src: image.getAttribute('src'),
  alt: image.alt,
}));
let firstLook = 0;
let switchAnimation;
function moveGallery(direction) {
  firstLook = (firstLook + direction + originalLooks.length) % originalLooks.length;
  for (const [index, image] of Array.from(looks.children).entries()) {
    const look = originalLooks[(firstLook + index) % originalLooks.length];
    image.src = look.src;
    image.alt = look.alt;
  }
  looks.style.setProperty('--slide', (12 * direction) + 'px');
  looks.classList.remove('switching');
  cancelAnimationFrame(switchAnimation);
  switchAnimation = requestAnimationFrame(() => { looks.classList.add('switching'); });
  looksStatus.textContent = 'Первый образ в ряду: ' + (firstLook + 1) + ' из ' + originalLooks.length + '.';
}
document.querySelector('.previous').addEventListener('click', () => moveGallery(-1));
document.querySelector('.next').addEventListener('click', () => moveGallery(1));

let touchStart;
gallery.addEventListener('touchstart', (event) => {
  touchStart = event.targetTouches.length === 1 ? event.targetTouches[0] : null;
}, { passive: true });
gallery.addEventListener('touchend', (event) => {
  if (!touchStart) return;
  const point = event.changedTouches[0];
  const dx = point.clientX - touchStart.clientX;
  const dy = point.clientY - touchStart.clientY;
  touchStart = null;
  if (Math.abs(dx) > 40 && Math.abs(dx) > 1.5 * Math.abs(dy)) {
    moveGallery(dx < 0 ? 1 : -1);
  }
}, { passive: true });
gallery.addEventListener('touchcancel', () => { touchStart = null; });

const replyKey = 'order-15-rsvp-v1';
const attendance = document.querySelector('#attendance');
const guest = attendance.elements.guest;
const replyStatus = document.querySelector('#reply-status');
const replies = [...attendance.querySelectorAll('[data-reply]')];
let savedReply;
const newGuest = document.querySelector('#new-guest');
newGuest.addEventListener('click', () => {
  savedReply = null;
  saveReplyLocally();
  guest.value = '';
  showReply(null);
  replyStatus.textContent = '';
  guest.focus();
});

function guestRecord(name) {
  if (savedReply?.guest !== name) {
    savedReply = {id: crypto.randomUUID(), guest: name, reply: null};
    saveReplyLocally();
  }
  return savedReply;
}

function showReply(value) {
  for (const button of replies) {
    button.setAttribute('aria-pressed', String(button.dataset.reply === value));
  }
}

try {
  savedReply = JSON.parse(localStorage.getItem(replyKey));
  if (savedReply) {
    guest.value = savedReply.guest;
    showReply(savedReply.reply);
  }
} catch {
  // The form still works when local storage is unavailable.
}

guest.addEventListener('input', () => guest.setCustomValidity(''));

attendance.addEventListener('submit', async (event) => {
  event.preventDefault();
  const reply = event.submitter?.dataset.reply;
  const name = guest.value.trim().replace(/\s+/g, ' ');
  if (!name) {
    guest.setCustomValidity('Введите ваше ФИО.');
    guest.reportValidity();
    return;
  }
  if (!reply) {
    replyStatus.textContent = 'Выберите «Я буду» или «Не смогу».';
    return;
  }
  const endpoint = window.order15RsvpUrl;
  if (!endpoint) {
    replyStatus.textContent = 'Приём ответов пока недоступен.';
    return;
  }

  const record = guestRecord(name);
  replies.forEach(button => { button.disabled = true; });
  guest.readOnly = true;
  newGuest.disabled = true;
  replyStatus.textContent = 'Отправляем ответ…';
  try {
    await sendToSheet(endpoint, {id: record.id, guest: name, reply});
    record.reply = reply;
    saveReplyLocally();
    showReply(reply);
    replyStatus.textContent = 'Спасибо! Ваш ответ получен.';
  } catch {
    replyStatus.textContent = 'Ответ не подтверждён. Попробуйте ещё раз.';
  } finally {
    guest.readOnly = false;
    newGuest.disabled = false;
    replies.forEach(button => { button.disabled = false; });
  }
});

function saveReplyLocally() {
  try {
    localStorage.setItem(replyKey, JSON.stringify(savedReply));
  } catch {
    // The response can still be submitted without local storage.
  }
}
async function sendToSheet(endpoint, values) {
  const response = await fetch(endpoint, {
    method: 'POST',
    body: new URLSearchParams(values),
    signal: AbortSignal.timeout(20000),
  });
  if (!response.ok || !(await response.json()).ok) throw new Error('Google Sheets did not confirm the submission');
}
const audio = document.querySelector('audio');
const play = document.querySelector('.play');
const audioStatus = document.querySelector('#audio-status');

function updatePlayer() {
  const playing = !audio.paused && !audio.ended;
  play.closest('.player').classList.toggle('is-playing', playing);
  play.setAttribute('aria-label', playing ? 'Приостановить музыку' : 'Воспроизвести музыку');
}
for (const event of ['playing', 'pause', 'ended']) audio.addEventListener(event, updatePlayer);
play.addEventListener('click', () => {
  if (!audio.paused) {
    audio.pause();
    return;
  }
  startMusic();
});

async function startMusic() {
  audioStatus.textContent = '';
  try {
    await audio.play();
  } catch (error) {
    if (error.name !== 'AbortError') audioStatus.textContent = 'Музыка недоступна.';
  }
}

const dialog = document.querySelector('dialog');
const trackForm = document.querySelector('#track-form');
const track = document.querySelector('#track');
const trackStatus = document.querySelector('#track-status');

const trackGuest = document.querySelector('#track-guest');
const trackButton = trackForm.querySelector('button[type=submit]');
let pendingTrack;

document.querySelector('.suggest').addEventListener('click', () => {
  trackStatus.textContent = '';
  trackGuest.value = guest.value.trim();
  dialog.showModal();
});
document.querySelector('#close-track').addEventListener('click', () => dialog.close());
track.addEventListener('input', () => track.setCustomValidity(''));
trackGuest.addEventListener('input', () => trackGuest.setCustomValidity(''));

trackForm.addEventListener('submit', async (event) => {
  event.preventDefault();
  if (trackButton.disabled) return;
  const title = track.value.trim();
  const name = trackGuest.value.trim().replace(/\s+/g, ' ');
  if (!name) {
    trackGuest.setCustomValidity('Введите ваше ФИО.');
    trackGuest.reportValidity();
    return;
  }
  if (!title) {
    track.setCustomValidity('Введите название трека.');
    track.reportValidity();
    return;
  }
  const endpoint = window.order15RsvpUrl;
  if (!endpoint) {
    trackStatus.textContent = 'Приём предложений пока недоступен.';
    return;
  }
  const record = guestRecord(name);
  if (pendingTrack?.track !== title || pendingTrack?.guestId !== record.id) {
    // The guest UUID prefix links the track to the RSVP. The random tail identifies this submission.
    const id = record.id.slice(0, 24) + crypto.randomUUID().slice(24);
    pendingTrack = {id, guestId: record.id, kind: 'track', track: title, guest: name};
  }
  guest.value = name;
  showReply(record.reply);
  trackButton.disabled = true;
  track.readOnly = true;
  trackGuest.readOnly = true;
  trackStatus.textContent = 'Отправляем трек…';
  try {
    await sendToSheet(endpoint, pendingTrack);
    pendingTrack = null;
    track.value = '';
    trackStatus.textContent = 'Спасибо! Трек добавлен в список.';
  } catch {
    trackStatus.textContent = 'Отправка не подтверждена. Попробуйте ещё раз.';
  } finally {
    track.readOnly = false;
    trackGuest.readOnly = false;
    trackButton.disabled = false;
  }
});
const waveform = document.querySelector('.wave');
for (let index = 0; index < 56; index++) {
  const bar = document.createElement('span');
  bar.style.setProperty('--bar', 2 + Math.abs(Math.sin(index * 2.47) * Math.sin(index * .29)) * 27);
  bar.style.setProperty('--delay', (-index * .06) + 's');
  waveform.append(bar);
}

if ('IntersectionObserver' in window) {
  const reveal = new IntersectionObserver((entries) => {
    for (const entry of entries) {
      if (!entry.isIntersecting) continue;
      entry.target.classList.add('shown');
      reveal.unobserve(entry.target);
    }
  }, { threshold: .12 });
  document.documentElement.classList.add('motion-ready');
  document.querySelectorAll('[data-rise]').forEach((element) => reveal.observe(element));
}

if ('IntersectionObserver' in window) {
  const lighting = new IntersectionObserver((entries) => {
    for (const entry of entries) {
      entry.target.classList.toggle('illuminated', entry.isIntersecting);
    }
  }, { threshold: .22 });
  document.querySelectorAll('[data-atmosphere]').forEach((panel) => lighting.observe(panel));
}
