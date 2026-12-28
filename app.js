import { initialState, adjust, toggleDoor, startPause, stop, tick, formatTime } from './model.js';
const app = document.querySelector('.appliance');
const el = id => document.getElementById(id);
let state = initialState();
let muted = false;
let audio = null;
let interval = null;
let motor = null;
let lastTick = 0;
function tone(freq, at, duration=.09, gain=.028) {
  if (muted || !audio) return;
  const oscillator=audio.createOscillator(), volume=audio.createGain();
  oscillator.type='sine'; oscillator.frequency.value=freq;
  volume.gain.setValueAtTime(0,at);
  volume.gain.linearRampToValueAtTime(gain,at+.012);
  volume.gain.exponentialRampToValueAtTime(.0001,at+duration);
  oscillator.connect(volume); volume.connect(audio.destination);
  oscillator.start(at); oscillator.stop(at+duration+.02);
}
function unlockAudio() {
  if (muted) return;
  try { audio ||= new (window.AudioContext || window.webkitAudioContext)(); if(audio.state==='suspended') audio.resume().catch(()=>{}); } catch {}
}
function stopMotor(){
  if(!motor||!audio)return;
  const active=motor; motor=null; const now=audio.currentTime;
  active.gain.gain.cancelScheduledValues(now); active.gain.gain.setTargetAtTime(.0001,now,.025);
  active.osc.stop(now+.15);
}
function updateMotor(){
  if(!state.running||muted){stopMotor();return;}
  unlockAudio(); if(!audio||motor)return;
  const osc=audio.createOscillator(), gain=audio.createGain();
  osc.type='sine'; osc.frequency.value=105;
  gain.gain.setValueAtTime(0,audio.currentTime);
  gain.gain.linearRampToValueAtTime(.011,audio.currentTime+.18);
  osc.connect(gain); gain.connect(audio.destination); osc.start();
  motor={osc,gain};
}
function beep() { if(muted) return; unlockAudio(); if(audio) tone(820,audio.currentTime,.075,.028); }
function ding() { if(muted || !audio) return; const now=audio.currentTime; tone(1050,now,.35,.045); tone(1575,now+.04,.27,.018); tone(1050,now+.43,.33,.035); }
const segmentPatterns = ['abcdef','bc','abdeg','abcdg','bcfg','acdfg','acdefg','abc','abcdefg','abcdfg'];
function renderDigits(){
  const label=formatTime(state.seconds), target=el('digits');
  target.setAttribute('aria-label',label);
  if(target.dataset.value===label)return;
  target.dataset.value=label; target.replaceChildren();
  for (const char of label){
    const digit=document.createElement('span');
    digit.setAttribute('aria-hidden','true');
    if(char===':'){digit.className='seven-colon';digit.innerHTML='<i></i><i></i>';}
    else{
      digit.className='seven-digit';
      for(const segment of 'abcdefg'){const bar=document.createElement('i');bar.className='segment '+segment+(segmentPatterns[Number(char)].includes(segment)?' lit':'');digit.append(bar);}
    }
    target.append(digit);
  }
}
function render() {
  app.classList.toggle('is-open', state.doorOpen);
  app.classList.toggle('is-running', state.running);
  app.classList.toggle('is-done', state.done);
  renderDigits();
  el('status').textContent=state.doorOpen?'DOOR OPEN':state.running?'COOKING':state.done?'DONE':state.seconds?'READY':'READY';
  el('start-label').textContent=state.running?'PAUSE':'START';
  el('start-symbol').textContent=state.running?'Ⅱ':'▶';
  el('start').disabled=state.doorOpen;
  el('start-sub').textContent=state.running?'Pause cooking':'Select / +30s';
  el('door-label').textContent=state.doorOpen?'CLOSE DOOR':'OPEN DOOR';
  el('door-caption').textContent=state.doorOpen?'PUSH TO CLOSE':'PUSH TO OPEN';
  el('door').setAttribute('aria-expanded',String(state.doorOpen));
  el('door').setAttribute('aria-label',state.doorOpen?'Close microwave door':'Open microwave door');
  el('door-release').setAttribute('aria-label',state.doorOpen?'Close microwave door':'Open microwave door');
  el('progress').firstElementChild.style.width=(state.total?Math.min(100,((state.total-state.seconds)/state.total)*100):0)+'%';
  document.querySelectorAll('[data-add],[data-preset]').forEach(button=>button.setAttribute('aria-disabled', String(state.running)));
  updateMotor();
}
function syncTimer() {
  if(interval!==null){ clearInterval(interval); interval=null; }
  if(!state.running)return;
  lastTick=performance.now();
  interval=setInterval(()=>{
    const now=performance.now(), seconds=Math.floor((now-lastTick)/1000);
    if(!seconds || !state.running)return;
    lastTick+=seconds*1000;
    const previous=state;
    state=tick(state,seconds);
    if(!state.running){ clearInterval(interval); interval=null; if(state.done&&!previous.done) ding(); }
    render();
  },120);
}
function doorToggle(){beep();state=toggleDoor(state);syncTimer();render();}
el('door').addEventListener('click',doorToggle);
el('door-release').addEventListener('click',doorToggle);
document.querySelectorAll('[data-add]').forEach(button=>button.addEventListener('click',()=>{beep();state=adjust(state,Number(button.dataset.add));render();}));
document.querySelectorAll('[data-preset]').forEach(button=>button.addEventListener('click',()=>{beep();if(!state.running){state=adjust(stop(state), Number(button.dataset.preset));render();}}));
el('start').addEventListener('click',()=>{beep();if(!state.running&&state.seconds===0&&!state.doorOpen){state=adjust(state,30);}state=startPause(state);syncTimer();render();});
el('stop').addEventListener('click',()=>{beep();state=stop(state);syncTimer();render();});
el('sound').addEventListener('click',()=>{muted=!muted; el('sound-label').textContent=muted?'Sound off':'Sound on';el('sound-icon').textContent=muted?'◖×':'◖))';el('sound').setAttribute('aria-pressed',String(muted));el('sound').setAttribute('aria-label',muted?'Unmute sound':'Mute sound');if(!muted)beep();updateMotor();});
document.addEventListener('visibilitychange',()=>{if(document.hidden&&state.running){state=startPause(state);syncTimer();render();}});
render();
