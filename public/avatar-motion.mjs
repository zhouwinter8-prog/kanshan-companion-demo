export class AvatarMotion {
  constructor(play,{automatic=true}={}){this.play=play;this.automatic=automatic;this.paused=false;this.state='idle';}
  run(name,{manual=false}={}){if(!['idle','nod','wave'].includes(name)||this.paused||(!manual&&!this.automatic))return;this.state=name;this.play(name);}
  activity(stage){if(stage==='welcome')this.run('wave');else if(stage==='received'||stage==='done')this.run('nod');else if(stage==='error'||stage==='stopped')this.run('idle');}
  finished(){this.run('idle');}
  pause(value){this.paused=value;}
}
