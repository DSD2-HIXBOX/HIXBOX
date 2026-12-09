// Hand-drawn outlines in a shared 100 × 100 sketch area.
const sketches = {
  fire: {
    color: '#91c9ac',
    path: 'M47 91 C24 88 12 76 15 57 Q16 48 22 40 Q23 51 31 52 C26 32 49 25 47 7 Q67 19 62 43 Q72 40 74 29 C94 51 92 82 62 90 M45 88 C33 74 43 63 52 51 Q52 66 62 67 Q65 81 55 88'
  },
  extinguisher: {
    color: '#91c9ac',
    path: 'M38 40 Q37 33 48 30 L64 30 Q72 33 72 43 L71 86 Q71 91 65 92 L43 92 Q37 91 37 85 Z M47 30 L47 22 L59 22 L60 30 M45 20 L65 16 M52 16 L67 10 M47 20 C31 17 25 28 25 45 L24 52 M22 51 L28 52 L28 65 L19 64 Z M39 79 Q53 81 70 79 M46 47 L63 46 L63 63 L46 64 Z'
  },
  earthquake: {
    color: '#91c9ac',
    path: 'M19 46 L48 18 L80 39 M27 42 L30 70 L71 65 L68 40 M45 68 L43 51 L54 50 L56 66 M9 32 L5 43 L10 48 M86 35 L92 41 L88 54 M9 81 L38 78 L49 72 L45 80 L60 77 L52 89 L64 84 L89 81'
  },
  flood: {
    color: '#91c9ac',
    path: 'M8 53 C21 54 26 46 34 34 C42 22 54 17 67 21 Q54 22 53 32 Q52 42 62 42 Q70 43 73 36 M9 60 Q18 65 29 58 Q38 70 50 58 Q62 68 73 57 Q82 62 92 55 M10 78 Q21 84 31 76 Q42 86 52 76 Q63 84 74 75 Q84 80 92 73'
  }
}

export function drawChalkCard(ctx,mission,random){
  ctx.font='82px "Classroom Chalk", sans-serif'
  const metrics=ctx.measureText(mission.label)
  const x=(320+metrics.actualBoundingBoxLeft-metrics.actualBoundingBoxRight)/2
  const y=272+(metrics.actualBoundingBoxAscent-metrics.actualBoundingBoxDescent)/2
  ctx.fillStyle='#fff9e7'
  ctx.fillText(mission.label,x,y)

  const {path,color}=sketches[mission.id]
  ctx.save()
  ctx.translate(160,143)
  ctx.scale(1.5,1.5)
  ctx.translate(-50,-50)
  ctx.strokeStyle=color
  ctx.lineWidth=3.9
  ctx.lineJoin='round'
  ctx.lineCap='round'
  ctx.stroke(new Path2D(path))
  ctx.restore()

  // Larger missing flecks remain visible after the card is scaled onto the board.
  const area=ctx.getImageData(20,25,280,285)
  for(let y=0;y<area.height;y++)for(let x=0;x<area.width;x++){
    const i=4*(y*area.width+x)+3
    if(!area.data[i])continue
    area.data[i]*=.52+.48*random()
    if(random()<.07){
      const length=1+Math.floor(random()*4)
      for(let j=0;j<length && x+j<area.width;j++){
        area.data[i+j*4]*=.1
        if(y+1<area.height)area.data[i+(area.width+j)*4]*=.32
      }
    }
  }
  ctx.putImageData(area,20,25)
}
