export function fitImage(width,height,sourceWidth,sourceHeight) {
 const scale=Math.min(width/sourceWidth,height/sourceHeight);
 const w=sourceWidth*scale,h=sourceHeight*scale;
 return [(width-w)/2,(height-h)/2,w,h];
}
