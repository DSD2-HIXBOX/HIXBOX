import {Box3,Sphere,Vector3} from 'three';
// Split earthquake parts share vertex buffers. Bounds must use selected indices,
// otherwise a single desk inherits the bounding sphere of the entire batch.
export function indexedBounds(g){const a=g.attributes.position,idx=g.index,box=new Box3(),p=new Vector3();if(!a)return;
 if(idx){for(let i=0;i<idx.count;i++){p.fromBufferAttribute(a,idx.getX(i));box.expandByPoint(p);}}else box.setFromBufferAttribute(a);
 g.boundingBox=box;g.boundingSphere=box.getBoundingSphere(new Sphere());return g;
}
