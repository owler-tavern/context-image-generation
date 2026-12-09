import test from 'node:test';
import assert from 'node:assert/strict';
import { readRasterDimensions as read } from '../lib/providers/raster-dimensions.js';
const bytes = value => Uint8Array.from(value);
const png = bytes(Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/a4sAAAAASUVORK5CYII=','base64'));
const jpeg = marker => bytes([255,216,255,224,0,4,1,2,255,marker,0,11,8,0,50,0,80,1,1,17,0,255,217]);
test('PNG, GIF and baseline/progressive JPEG header dimensions',()=>{
 assert.deepEqual(read(png,'image/png'),{width:1,height:1});
 assert.deepEqual(read(bytes([71,73,70,56,57,97,32,3,88,2,0,0,0]),'image/gif'),{width:800,height:600});
 for(const marker of [0xc0,0xc2]) assert.deepEqual(read(jpeg(marker),'image/jpeg'),{width:80,height:50});
});
test('malformed, truncated, unknown and out-of-bounds metadata stay unknown',()=>{
 assert.equal(read(png.subarray(0,24),'image/png'),null);
 const huge=png.slice(); huge.set([0,1,134,161],16); assert.equal(read(huge,'image/png'),null);
 const bad=jpeg(0xc2); assert.equal(read(bad.subarray(0,18),'image/jpeg'),null); bad[10]=0; bad[11]=1; assert.equal(read(bad,'image/jpeg'),null);
 assert.equal(read(bytes([255,216,255,217]),'image/jpeg'),null); assert.equal(read(png,'image/avif'),null);
});
test('WebP extended, lossless and lossy headers',()=>{
 const make=(tag,data)=>bytes([...Buffer.from('RIFF'),...bytes([data.length+12,0,0,0]),...Buffer.from('WEBP'),...Buffer.from(tag),...bytes([data.length,0,0,0]),...data]);
 assert.deepEqual(read(make('VP8X',[0,0,0,0,99,0,0,49,0,0]),'image/webp'),{width:100,height:50});
 assert.deepEqual(read(make('VP8L',[47,99,64,12,0]),'image/webp'),{width:100,height:50});
 assert.deepEqual(read(make('VP8 ',[0,0,0,157,1,42,100,0,50,0]),'image/webp'),{width:100,height:50});
 assert.equal(read(make('VP8X',[0,0,0,0]),'image/webp'),null);
});
