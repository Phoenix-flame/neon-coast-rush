export class AudioManager {
  constructor() {
    this.context=null;this.sfxBus=null;this.musicGain=null;this.vehicleGain=null;this.engineFilter=null;
    this.engineMain=null;this.engineHarmonic=null;this.engineSub=null;this.driftGain=null;this.nitroGain=null;
    this.soundVolume=.7;this.musicVolume=.35;this.started=false;this.paused=true;
  }

  async start() {
    if(this.started){await this.context?.resume();return;}
    const AudioContext=window.AudioContext||window.webkitAudioContext;if(!AudioContext)return;
    try{
      this.context=new AudioContext();
      const compressor=this.context.createDynamicsCompressor();compressor.threshold.value=-18;compressor.knee.value=12;compressor.ratio.value=4;compressor.attack.value=.004;compressor.release.value=.18;compressor.connect(this.context.destination);
      this.sfxBus=this.context.createGain();this.sfxBus.gain.value=this.soundVolume;this.sfxBus.connect(compressor);
      this.createEngine();this.createContinuousEffects();this.createMusic();this.started=true;
      await this.context.resume();this.setPaused(this.paused);
    }catch(error){console.warn('Audio disabled:',error);}
  }

  createEngine(){
    this.vehicleGain=this.context.createGain();this.vehicleGain.gain.value=.0001;this.vehicleGain.connect(this.sfxBus);
    this.engineFilter=this.context.createBiquadFilter();this.engineFilter.type='lowpass';this.engineFilter.frequency.value=520;this.engineFilter.Q.value=1.2;this.engineFilter.connect(this.vehicleGain);
    const addLayer=(type,gainValue)=>{const oscillator=this.context.createOscillator(),gain=this.context.createGain();oscillator.type=type;gain.gain.value=gainValue;oscillator.connect(gain);gain.connect(this.engineFilter);oscillator.start();return oscillator;};
    this.engineMain=addLayer('triangle',1);
    this.engineHarmonic=addLayer('sawtooth',.11);
    this.engineSub=addLayer('sine',.24);
  }

  createContinuousEffects(){
    const drift=this.createNoiseLoop('bandpass',1250,.75),nitro=this.createNoiseLoop('bandpass',720,.55);
    this.driftGain=drift.gain;this.nitroGain=nitro.gain;
  }

  createNoiseLoop(type,frequency,q){
    const seconds=2,length=this.context.sampleRate*seconds,buffer=this.context.createBuffer(1,length,this.context.sampleRate),data=buffer.getChannelData(0);
    let previous=0;for(let i=0;i<length;i++){const white=Math.random()*2-1;previous=previous*.82+white*.18;data[i]=previous;}
    const source=this.context.createBufferSource(),filter=this.context.createBiquadFilter(),gain=this.context.createGain();source.buffer=buffer;source.loop=true;filter.type=type;filter.frequency.value=frequency;filter.Q.value=q;gain.gain.value=.0001;source.connect(filter);filter.connect(gain);gain.connect(this.sfxBus);source.start();return{source,filter,gain};
  }

  createMusic(){
    this.musicGain=this.context.createGain();this.musicGain.gain.value=this.musicVolume*.045;this.musicGain.connect(this.context.destination);
    [[55,.55],[82.41,.18],[110,.08]].forEach(([frequency,volume])=>{const oscillator=this.context.createOscillator(),gain=this.context.createGain();oscillator.type='sine';oscillator.frequency.value=frequency;gain.gain.value=volume;oscillator.connect(gain);gain.connect(this.musicGain);oscillator.start();});
  }

  updateEngine(rpm,speedRatio,nitro,drifting){
    if(!this.started)return;const now=this.context.currentTime;
    if(this.paused){this.fadeVehicle(now);return;}
    const base=32+rpm*.0135;
    this.engineMain.frequency.setTargetAtTime(base,now,.045);this.engineHarmonic.frequency.setTargetAtTime(base*2.02,now,.04);this.engineSub.frequency.setTargetAtTime(base*.5,now,.055);
    this.engineFilter.frequency.setTargetAtTime(320+rpm*.105+(nitro?260:0),now,.06);
    this.vehicleGain.gain.setTargetAtTime(.018+speedRatio*.048+(nitro ? .016 : 0),now,.055);
    this.driftGain.gain.setTargetAtTime(drifting ? .018+speedRatio*.012 : .0001,now,.07);
    this.nitroGain.gain.setTargetAtTime(nitro ? .027 : .0001,now,.08);
  }

  fadeVehicle(now=this.context?.currentTime??0){
    if(!this.started)return;this.vehicleGain.gain.setTargetAtTime(.0001,now,.035);this.driftGain.gain.setTargetAtTime(.0001,now,.035);this.nitroGain.gain.setTargetAtTime(.0001,now,.035);
  }

  setPaused(paused){
    this.paused=paused;if(!this.started)return;const now=this.context.currentTime;
    if(paused)this.fadeVehicle(now);
    this.musicGain.gain.setTargetAtTime(this.musicVolume*.045*(paused ? .35 : 1),now,.12);
  }

  tone(frequency=440,duration=.12,type='sine',volume=.06,slide=0){
    if(!this.started)return;const now=this.context.currentTime,oscillator=this.context.createOscillator(),gain=this.context.createGain();oscillator.type=type;oscillator.frequency.setValueAtTime(frequency,now);if(slide)oscillator.frequency.exponentialRampToValueAtTime(Math.max(20,frequency+slide),now+duration);gain.gain.setValueAtTime(.0001,now);gain.gain.exponentialRampToValueAtTime(Math.max(.0002,volume),now+.012);gain.gain.exponentialRampToValueAtTime(.0001,now+duration);oscillator.connect(gain);gain.connect(this.sfxBus);oscillator.start(now);oscillator.stop(now+duration+.02);
  }

  noise(duration=.12,volume=.05,cutoff=900){
    if(!this.started)return;const length=Math.ceil(this.context.sampleRate*duration),buffer=this.context.createBuffer(1,length,this.context.sampleRate),data=buffer.getChannelData(0);for(let i=0;i<length;i++)data[i]=Math.random()*2-1;const source=this.context.createBufferSource(),filter=this.context.createBiquadFilter(),gain=this.context.createGain();source.buffer=buffer;filter.type='lowpass';filter.frequency.value=cutoff;gain.gain.setValueAtTime(Math.max(.0002,volume),this.context.currentTime);gain.gain.exponentialRampToValueAtTime(.0001,this.context.currentTime+duration);source.connect(filter);filter.connect(gain);gain.connect(this.sfxBus);source.start();
  }

  play(name,strength=1){
    if(this.paused&&name!=='ui')return;
    const sounds={
      countdown:()=>{this.tone(420,.13,'sine',.05);this.tone(630,.1,'sine',.018);},
      go:()=>{this.tone(520,.3,'triangle',.065,520);this.tone(1040,.22,'sine',.025,420);},
      checkpoint:()=>{this.tone(780,.14,'sine',.045,210);this.tone(1170,.1,'sine',.018);},
      nitro:()=>{this.noise(.24,.045,1800);this.tone(95,.28,'sine',.035,120);},
      collision:()=>{this.noise(.14,Math.min(.09,.035+.045*strength),620);this.tone(58,.16,'sine',.035+.025*strength,-18);},
      drift:()=>{},
      landing:()=>{this.noise(.13,.03+.04*strength,420);this.tone(52,.14,'sine',.045);},
      ui:()=>this.tone(620,.06,'sine',.026,80)
    };sounds[name]?.();
  }

  setVolumes(sound,music){
    this.soundVolume=sound;this.musicVolume=music;if(this.sfxBus)this.sfxBus.gain.setTargetAtTime(sound,this.context.currentTime,.05);if(this.musicGain)this.musicGain.gain.setTargetAtTime(music*.045*(this.paused ? .35 : 1),this.context.currentTime,.08);
  }
}
