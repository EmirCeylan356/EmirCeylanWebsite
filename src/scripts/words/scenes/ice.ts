// ICE: frost grows in from the edges until the page is a block of ice. It cracks three times and
// comes down in pieces, and the page behind it is as it was.
import { PX, ease, seg, type Scene } from '../stage';
import { Shards, chunks } from '../shards';

const BLOWS = [3.1, 3.7, 4.2], FALL = 4.75;

// Frost ferns: every cell of a loose grid is one crystal with its own direction, a stem and
// branches at 60 degrees. Three sizes of them make the height map everything else is lit from.
const FERNS = `
float fern(vec2 q){
  vec2 i=floor(q), f=fract(q); float best=9.; vec2 at=vec2(0.),id=vec2(0.);
  for(int y=-1;y<=1;y++) for(int x=-1;x<=1;x++){ vec2 g=vec2(x,y), r=g+h22(i+g)-f; float d=dot(r,r); if(d<best){best=d;at=r;id=i+g;} }
  float a=h2(id+7.)*6.283; vec2 l=mat2(cos(a),-sin(a),sin(a),cos(a))*at;
  l.y=abs(l.y); float stem=smoothstep(.05,.0,l.y);
  float k=(l.x+l.y*.58)*7., b=abs(fract(k)-.5)*2.;
  float twig=smoothstep(.42,.0,b)*smoothstep(.75,.05,l.y);
  return (stem*.7+twig*.6)*(1.-smoothstep(.2,.75,sqrt(best)))+.22*(1.-sqrt(best));
}
float relief(vec2 q){ vec2 w=vec2(fbm(q/170.),fbm(q/170.+9.))*46.; return fern((q+w)/150.)*.55+fern((q-w)/62.+3.)*.34+fern((q+w*.5)/27.+11.)*.2; }
void main(){ ${PX}
  float h=relief(p); vec2 g=vec2(relief(p+vec2(1.6,0.))-h, relief(p+vec2(0.,1.6))-h)/1.6;
  o=vec4(h, g*3.+.5, fbm(p/95.)*.34+fern(p/120.)*.12);
}`;
const ICE = `uniform vec2 hit, word; uniform float grow, wordw; uniform vec3 front; uniform sampler2D ferns;
float cover(vec2 q, float n){
  float m=min(R.x,R.y), e=min(min(q.x,R.x-q.x),min(q.y,R.y-q.y))/m;
  vec2 d=(q-word)/vec2(wordw*.62+60.,m*.2); float w=length(d)*.32+.06;    // it also starts on the word
  float near=min(e*1.25,w+.3);
  return clamp((grow-near-(n-.167))*4.2,0.,1.);
}
void main(){
  vec4 k=texture(ferns, vec2(q.x/R.x, 1.-q.y/R.y)); float f=cover(q,k.a), h=k.r; vec2 g=(k.gb-.5)/3.;
  float m=min(R.x,R.y), rim=smoothstep(.42,0.,min(min(q.x,R.x-q.x),min(q.y,R.y-q.y))/m+(fbm(q/140.+5.)-.5)*.22); // thickest at the edges
  vec3 n=normalize(vec3(-g*7.*f+nrm.xy*.9, .55));
  vec2 roll=vec2(noise(q/38.),noise(q/38.+31.))-.5;               // the slow lens of thick ice
  vec2 bent=q-g*34.*f+roll*13.*f+nrm.xy*20.;
  float d=distance(q,hit)*(.8+.5*fbm(q/120.+4.));
  float reach=blow<.5?front.x:blow<1.5?front.y:blow<2.5?front.z:0., seen=smoothstep(reach,reach-50.,d), any=smoothstep(front.x,front.x-50.,d);
  bent+=(sd.xy-.5)*9.*any;
  vec3 raw=soft(bent, f*(.7+1.6*rim+.5*h));
  float y=luma(raw);
  vec3 cold=mix(raw, mix(vec3(.012,.028,.045),vec3(.84,.94,1.),smoothstep(0.,.95,y)), .5*f); // the crimson stays alive under it
  vec3 L=normalize(vec3(-.45,-.7,.62)); float dif=max(0.,dot(n,L)), spec=pow(max(0.,dot(reflect(-L,n),vec3(0.,0.,1.))),24.);
  vec3 c=mix(raw,cold,f);
  float rime=f*smoothstep(.14,.72,h)*(.42+1.25*rim);
  c+=vec3(.70,.86,.97)*rime*(.12+.42*dif)+vec3(.92,.98,1.)*spec*f*(.22+.4*rim);
  c+=mix(vec3(.018,.04,.062),vec3(.30,.41,.50),rim*rim)*f*(.45+.75*fbm(q/160.+2.));
  // The growing edge is wettest and brightest.
  c+=vec3(.75,.92,1.)*smoothstep(0.,.25,f)*smoothstep(.8,.25,f)*(.10+.5*h);
  // Sparkle, slow.
  float sp=h2(floor(q/3.)); c+=vec3(1.)*step(.9968,sp)*f*pow(.5+.5*sin(T*2.4+sp*900.),6.)*.8;
  // Cracks: a hairline that comes and goes, and behind it the broken face inside the ice, seen at a slant.
  float vein=noise(q/11.)*.65+noise(q/3.)*.35, wide=(blow<.5?1.15:blow<1.5?.8:.55)*(.35+1.1*vein), px=.75/D;
  float line=smoothstep(wide+px,max(0.,wide-px),edge)*seen*(.30+.70*smoothstep(.25,.7,vein));
  float side=step(.5,fract(sd.x*7.+blow*.37)), deep=(14.+34.*sd.y)*side, sheet=smoothstep(deep,0.,edge)*seen*side; // only one side of a crack catches light
  float grainy=.35+.65*noise(vec2(edge*.35,dot(q,vec2(.7,.7))*.09)+sd.xy*40.);
  c+=vec3(.42,.60,.72)*sheet*sheet*grainy*(.05+.20*sd.z); c=mix(c,vec3(.90,.97,1.),line*.8);
  // Where it was struck the ice is crushed to powder.
  float hurt=smoothstep(m*.075,0.,distance(q,hit)*(.55+.9*fbm(q/16.)))*any; c=mix(c,vec3(.80,.90,.96)*(.65+.45*noise(q/2.)),hurt*.75);
  c*=1.+(sd.w-.5)*.42*any*step(.5,front.y); // pieces no longer lie in one plane
  float loose=min(1.,life*7.); float lit=pow(clamp(dot(normalize(nrm+vec3((sd.zw-.5)*.3,0.)),normalize(vec3(-.3,-.5,.8))),0.,1.),10.);
  c+=vec3(.6,.8,.95)*lit*.4*loose; if(nrm.z<0.) c=c*.75+vec3(.05,.09,.12);
  o=vec4(c,1.);
}`;

export default (): Scene => {
  let ice: Shards, ferns: WebGLTexture, hit: [number, number] = [0, 0], word = { x: 0, y: 0, w: 0 }, let_go = false;
  return {
    length: 6.7,
    build(s) { hit = [s.W * 0.56, s.H * 0.47]; ice = new Shards(s, chunks(s.W, s.H, hit), ICE); ferns = s.bake(s.program(FERNS)); },
    start(s) { word = s.box(); },
    frame(s, t, dt) {
      // The field slows down as it freezes, then stops.
      if (t < FALL) s.compose(dt * (1 - seg(t, 0, 2.2)), { blur: true, field: t < 2.2 });
      s.clear();
      const reach = Math.hypot(s.W, s.H), k = BLOWS.map((b) => ease.expo(seg(t, b, b + 0.45)));
      ice.draw(t, {
        ferns, hit, word: [word.x, word.y], wordw: word.w, go: FALL, spread: 0.00022, burst: 190, pull: 2300,
        grow: 0.06 + 1.12 * seg(t, 0, 2.95) ** 1.35, front: k.map((v, i) => v * reach * [0.62, 0.8, 1.35][i]),
      });
      let j = 0; for (const b of [...BLOWS, FALL]) if (t > b) j += Math.exp(-(t - b) * 12) * (b === FALL ? 12 : 6);
      s.cv.style.transform = j > 0.2 ? `translate(${(Math.sin(t * 95) * j).toFixed(1)}px, ${(Math.cos(t * 83) * j).toFixed(1)}px) scale(${(1 + j * 0.002).toFixed(4)})` : '';
      if (t > FALL + 0.12 && !let_go) {
        let_go = true; s.stir({ lend: false });
        s.name.hero.querySelector('.hero-inner')?.animate([{ scale: 0.965 }, { scale: 1.012, offset: 0.55 }, { scale: 1 }], { duration: 520, easing: 'ease-out' });
        s.name.word.forEach((l, i) => s.name.drop(l, (i - 1) * 160, -120 - 70 * i));
      }
    },
  };
};
