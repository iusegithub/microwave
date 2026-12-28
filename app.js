import { initialState, adjust, toggleDoor, startPause, stop, tick, formatTime } from './model.js?v=6';
const app = document.querySelector('.appliance');
const el = id => document.getElementById(id);
let state = initialState();
const muted = new URLSearchParams(location.search).get('mute') === '1';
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
  active.gain.gain.cancelScheduledValues(now);
  active.gain.gain.setTargetAtTime(.0001,now,.025);
  for (const source of active.sources) source.stop(now+.15);
}
function updateMotor(){
  if(!state.running||muted){stopMotor();return;}
  unlockAudio(); if(!audio||motor)return;
  const now=audio.currentTime, gain=audio.createGain(), sources=[];
  gain.gain.setValueAtTime(0,now);
  gain.gain.linearRampToValueAtTime(.13,now+.23);
  gain.connect(audio.destination);
  // Original low, harmonically rich electrical hum. Higher harmonics help
  // small phone speakers reproduce the sound without a loud bass tone.
  for (const [freq,level,kind] of [[100,.33,'triangle'],[200,.19,'sine'],[300,.10,'sine'],[400,.04,'sine']]) {
    const osc=audio.createOscillator(), mix=audio.createGain();
    osc.type=kind; osc.frequency.value=freq; mix.gain.value=level;
    osc.connect(mix); mix.connect(gain); osc.start(now); sources.push(osc);
  }
  // Soft, filtered fan air blends beneath the motor's steady buzz.
  const buffer=audio.createBuffer(1,audio.sampleRate*2,audio.sampleRate);
  const samples=buffer.getChannelData(0);
  for(let i=0;i<samples.length;i++)samples[i]=Math.random()*2-1;
  const fan=audio.createBufferSource(), filter=audio.createBiquadFilter(), fanLevel=audio.createGain();
  fan.buffer=buffer; fan.loop=true; filter.type='lowpass'; filter.frequency.value=1050; filter.Q.value=.45; fanLevel.gain.value=.20;
  fan.connect(filter); filter.connect(fanLevel); fanLevel.connect(gain); fan.start(now); sources.push(fan);
  motor={sources,gain};
}
function beep() { if(muted) return; unlockAudio(); if(audio) tone(820,audio.currentTime,.075,.028); }
// Brief original mechanical transients, not electronic tones.
function latchImpact(at, duration, frequency, level, weight) {
  const count=Math.ceil(audio.sampleRate*duration), buffer=audio.createBuffer(1,count,audio.sampleRate);
  const samples=buffer.getChannelData(0);
  for(let i=0;i<count;i++) {
    const t=i/audio.sampleRate, envelope=Math.min(1,t/.0015)*Math.exp(-t/(duration*.19));
    const noise=Math.random()*2-1;
    const resonance=Math.sin(2*Math.PI*frequency*t)*Math.exp(-t/(duration*.15));
    samples[i]=envelope*(noise*(1-weight)+resonance*weight);
  }
  const source=audio.createBufferSource(), filter=audio.createBiquadFilter(), volume=audio.createGain();
  source.buffer=buffer; filter.type='lowpass'; filter.frequency.value=2900; filter.Q.value=.5;
  volume.gain.value=level;
  source.connect(filter); filter.connect(volume); volume.connect(audio.destination); source.start(at);
}
function doorSound(opening) {
  if(muted)return; unlockAudio(); if(!audio)return;
  const now=audio.currentTime;
  if(opening) {
    // Spring latch releasing, then a small plastic mechanical tick.
    latchImpact(now,.055,760,.25,.15);
    latchImpact(now+.035,.065,390,.16,.25);
  } else {
    // Door meeting the cabinet, followed by its two latch catches.
    latchImpact(now,.095,160,.42,.65);
    latchImpact(now+.024,.055,650,.23,.18);
    latchImpact(now+.052,.045,890,.14,.15);
  }
}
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
  el('status').textContent=state.doorOpen?'DOOR OPEN':state.running?'COOKING':state.done?'DONE':state.paused?'PAUSED':'READY';
  el('start-label').textContent='START';
  el('start-symbol').textContent='▶';
  el('start').disabled=state.doorOpen;
  el('start-sub').textContent='Select / +30s';
  el('door-label').textContent=state.doorOpen?'CLOSE DOOR':'OPEN DOOR';
  el('door-caption').textContent=state.doorOpen?'PUSH TO CLOSE':'PUSH TO OPEN';
  el('door').setAttribute('aria-expanded',String(state.doorOpen));
  el('door').setAttribute('aria-label',state.doorOpen?'Close microwave door':'Open microwave door');
  el('door-release').setAttribute('aria-label',state.doorOpen?'Close microwave door':'Open microwave door');
  el('progress').firstElementChild.style.width=(state.total?Math.min(100,((state.total-state.seconds)/state.total)*100):0)+'%';
  document.querySelectorAll('[data-preset]').forEach(button=>button.setAttribute('aria-disabled', String(state.running)));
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
function doorToggle(){state=toggleDoor(state);syncTimer();render();doorSound(state.doorOpen);}
el('door').addEventListener('click',doorToggle);
el('door-release').addEventListener('click',doorToggle);
document.querySelectorAll('[data-add]').forEach(button=>button.addEventListener('click',()=>{beep();state=adjust(state,Number(button.dataset.add));render();}));
document.querySelectorAll('[data-preset]').forEach(button=>button.addEventListener('click',()=>{beep();if(!state.running){state=adjust(stop(state), Number(button.dataset.preset));render();}}));
el('start').addEventListener('click',()=>{beep();if(state.running){state=adjust(state,30);render();return;}if(state.seconds===0&&!state.doorOpen){state=adjust(state,30);}state=startPause(state);syncTimer();render();});
el('stop').addEventListener('click',()=>{beep();state=state.running?startPause(state):stop(state);syncTimer();render();});
document.addEventListener('visibilitychange',()=>{if(document.hidden&&state.running){state=startPause(state);syncTimer();render();}});
render();
