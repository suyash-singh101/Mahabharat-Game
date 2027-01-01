// Reversible layout for a block of interleaved elements. Floats are always
// handled as unsigned words, so sign bits, subnormals and zeros round-trip.
// The word layout is restored in the worker before Three sees any buffer.
const types=[null,Uint8Array,Uint16Array,null,Uint32Array]

function delta(values,stride,read){
  if(read){
    for(let i=stride;i<values.length;i++)values[i]+=values[i-stride]
  }else{
    for(let i=values.length-1;i>=stride;i--)values[i]-=values[i-stride]
  }
}

function terrain(pixels,n,row,read){
  // Median edge predictor. Traverse backwards when encoding so the
  // neighbours are always original samples, including at row boundaries.
  const end=read?pixels.length:-1,step=read?1:-1
  for(let i=read?0:pixels.length-1;i!==end;i+=step){
    const left=i>=n?pixels[i-n]:0
    const above=i>=row?pixels[i-row]:left
    const corner=i>=row+n?pixels[i-row-n]:0
    const prediction=Math.max(Math.min(left,above),Math.min(Math.max(left,above),left+above-corner))
    if(read)pixels[i]+=prediction
    else pixels[i]-=prediction
  }
}

function predict(values,n,mode,stride,read){
  if(mode===4)return terrain(values,n,stride,read)
  if(read&&(mode===1||mode===3))delta(values,n,true)
  if(mode===2||mode===3||mode===5){
    delta(values,stride,read)
    if(mode!==5)delta(values,stride,read)
  }
  if(!read&&(mode===1||mode===3))delta(values,n,false)
}

// 0 shuffles the byte lanes, 1 also differences successive elements,
// 2 differences animation in time twice, 3 also predicts across vertices,
// 4 predicts each surface channel from its spatial neighbours,
// 5 differences successive frames once.
export function filter(data,rows,read){
  let scratch=new Uint8Array(0)
  for(const [start,length,n,bytes,mode,stride] of rows){
    const pitch=n*bytes
    if(!types[bytes]||pitch<1||pitch>64||length%pitch||start%bytes||start<0||
       start+length>data.byteLength||mode<0||mode>5||mode>=2&&!(stride>0)){
      throw Error('Invalid media layout')
    }
    const values=new types[bytes](data.buffer,data.byteOffset+start,length/bytes)
    const array=new Uint8Array(data.buffer,data.byteOffset+start,length)
    if(!read)predict(values,n,mode,stride,false)
    if(pitch!==1){
      if(scratch.length<length)scratch=new Uint8Array(length)
      let k=0
      for(let j=0;j<pitch;j++){
        if(read){
          for(let i=j;i<length;i+=pitch)scratch[i]=array[k++]
        }else{
          for(let i=j;i<length;i+=pitch)scratch[k++]=array[i]
        }
      }
      array.set(scratch.subarray(0,length))
    }
    if(read)predict(values,n,mode,stride,true)
  }
  return data
}
