import math,wave,array,random
from pathlib import Path
SR=24000
Path('public/audio/earthquake').mkdir(parents=True,exist_ok=True)
def render(name,bpm,chords,melody):
 beat=60/bpm;duration=32*beat;buf=[0.0]*int(duration*SR)
 def note(midi,start,length,amp,kind='bell'):
  hz=440*2**((midi-69)/12);count=int(length*SR)
  for i in range(count):
   k=int(start*SR)+i
   if k>=len(buf):break
   t=i/SR;u=i/max(1,count-1);env=min(1,t/.012)*min(1,(length-t)/.055)
   if kind=='bell':v=(math.sin(2*math.pi*hz*t)+.24*math.sin(4*math.pi*hz*t)+.08*math.sin(6*math.pi*hz*t))*math.exp(-3.2*u)
   else:v=(math.sin(2*math.pi*hz*t)+.14*math.sin(4*math.pi*hz*t))*math.exp(-1.4*u)
   buf[k]+=amp*env*v
 for bar in range(8):
  chord=chords[bar%len(chords)]
  for j,m in enumerate(chord):
   note(m,bar*4*beat,3.8*beat,.035,'pad')
  for b in range(4):
   note(chord[0]-24,(bar*4+b)*beat,.7*beat,.08,'pad')
   note(chord[b%len(chord)]+12,(bar*4+b+.5)*beat,.4*beat,.042)
  for b,m in enumerate(melody[bar%len(melody)]):
   if m:note(m,(bar*4+b*.5)*beat,.8*beat,.075)
 peak=max(abs(x) for x in buf);gain=.75/max(1,peak)
 pcm=array.array('h',(int(max(-.95,min(.95,v*gain))*32767) for v in buf))
 with wave.open('/tmp/hix-bgm-'+name+'.wav','wb') as w:w.setnchannels(1);w.setsampwidth(2);w.setframerate(SR);w.writeframes(pcm)
render('intro',112,[[60,64,67],[57,60,64],[53,57,60],[55,59,62]],[[76,0,79,76,74,72,74,0],[72,76,79,0,81,79,76,0],[77,0,76,72,74,76,74,0],[74,0,71,74,79,0,72,0]])
render('evacuation',96,[[57,60,64],[53,57,60],[50,53,57],[52,56,59]],[[72,0,71,0,69,0,71,0],[69,0,72,0,76,0,72,0],[74,0,72,0,69,0,65,0],[68,0,71,0,76,0,71,0]])
render('success',108,[[60,64,67],[53,57,60],[55,59,62],[60,64,67]],[[72,76,79,0,84,0,79,0],[81,0,79,77,76,0,72,0],[74,79,83,0,86,0,83,79],[84,0,79,76,72,0,0,0]])
