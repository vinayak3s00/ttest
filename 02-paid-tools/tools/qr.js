/* ==========================================================================
   Minimal QR Code generator (byte mode, versions 1-10, EC level M).
   Self-contained — no external dependency. Renders to a canvas.
   Adapted to a compact form for the tools app. Good enough for URLs/text
   up to a few hundred chars.
   ========================================================================== */
window.QR = (function () {
  // Galois field tables for Reed-Solomon.
  const EXP = new Array(512), LOG = new Array(256);
  (function initGF(){ let x=1; for(let i=0;i<255;i++){ EXP[i]=x; LOG[x]=i; x<<=1; if(x&0x100)x^=0x11d; } for(let i=255;i<512;i++)EXP[i]=EXP[i-255]; })();
  const gmul=(a,b)=> (a===0||b===0)?0:EXP[LOG[a]+LOG[b]];

  function rsGenPoly(n){ let poly=[1]; for(let i=0;i<n;i++){ const np=new Array(poly.length+1).fill(0); for(let j=0;j<poly.length;j++){ np[j]^=gmul(poly[j],1); np[j+1]^=gmul(poly[j],EXP[i]); } poly=np; } return poly; }
  function rsEncode(data,ecLen){ const gen=rsGenPoly(ecLen); const res=new Array(ecLen).fill(0); for(let i=0;i<data.length;i++){ const factor=data[i]^res[0]; res.shift(); res.push(0); if(factor!==0) for(let j=0;j<gen.length-1;j++) res[j]^=gmul(gen[j+1],factor); } return res; }

  // Version capacities (byte mode, EC level M): [version, dataCodewords, ecPerBlock, numBlocks...]
  // Simplified table for versions 1-10, level M (single block groups where possible).
  const VERSIONS = [
    // ver, totalDataCW, ecCW/block, blocks
    {v:1, data:16, ec:10, blocks:1},
    {v:2, data:28, ec:16, blocks:1},
    {v:3, data:44, ec:26, blocks:1},
    {v:4, data:64, ec:18, blocks:2},
    {v:5, data:86, ec:24, blocks:2},
    {v:6, data:108, ec:16, blocks:4},
    {v:7, data:124, ec:18, blocks:4},
    {v:8, data:154, ec:22, blocks:4},
    {v:9, data:182, ec:22, blocks:5},
    {v:10, data:216, ec:26, blocks:5},
  ];

  function chooseVersion(len){
    // bytes needed: mode(4) + count(8 or 16) + data*8 + terminator, in codewords
    for (const V of VERSIONS){
      const size = V.v*4+17;
      const capacityBits = V.data*8;
      const countBits = V.v<10?8:16;
      const needBits = 4+countBits+len*8;
      if (needBits+4 <= capacityBits) return {...V, size};
    }
    return null; // too long
  }

  function buildBitStream(text, V){
    const enc = new TextEncoder().encode(text);
    const bits = [];
    const push = (val, n) => { for(let i=n-1;i>=0;i--) bits.push((val>>i)&1); };
    push(0b0100, 4);                       // byte mode
    push(enc.length, V.v<10?8:16);         // char count
    enc.forEach(b => push(b, 8));
    // terminator + pad to byte
    const capacityBits = V.data*8;
    for (let i=0;i<4 && bits.length<capacityBits;i++) bits.push(0);
    while (bits.length % 8 !== 0) bits.push(0);
    // pad bytes
    const padBytes=[0xEC,0x11]; let pi=0;
    while (bits.length < capacityBits){ push(padBytes[pi%2],8); pi++; }
    // to codewords
    const cw=[]; for(let i=0;i<bits.length;i+=8){ let b=0; for(let j=0;j<8;j++) b=(b<<1)|bits[i+j]; cw.push(b); }
    return cw;
  }

  function interleave(dataCW, V){
    const perBlock = Math.floor(V.data / V.blocks);
    const blocks=[]; let idx=0;
    for(let b=0;b<V.blocks;b++){ const d=dataCW.slice(idx, idx+perBlock); idx+=perBlock; blocks.push({d, ec:rsEncode(d, V.ec)}); }
    const out=[];
    for(let i=0;i<perBlock;i++) for(const bl of blocks) if(i<bl.d.length) out.push(bl.d[i]);
    for(let i=0;i<V.ec;i++) for(const bl of blocks) out.push(bl.ec[i]);
    return out;
  }

  // Build the module matrix with finder/timing/format, then place data + mask 0.
  function buildMatrix(codewords, V){
    const n=V.size; const m=Array.from({length:n},()=>new Array(n).fill(null));
    const setFinder=(r,c)=>{ for(let i=-1;i<=7;i++)for(let j=-1;j<=7;j++){ const rr=r+i,cc=c+j; if(rr<0||cc<0||rr>=n||cc>=n)continue; const inb=(i>=0&&i<=6&&(j===0||j===6))||(j>=0&&j<=6&&(i===0||i===6))||(i>=2&&i<=4&&j>=2&&j<=4); m[rr][cc]=inb?1:0; } };
    setFinder(0,0); setFinder(0,n-7); setFinder(n-7,0);
    for(let i=8;i<n-8;i++){ if(m[6][i]===null)m[6][i]=(i%2===0)?1:0; if(m[i][6]===null)m[i][6]=(i%2===0)?1:0; }
    m[n-8][8]=1; // dark module
    // reserve format areas
    const reserve=(r,c)=>{ if(m[r][c]===null)m[r][c]=0; };
    for(let i=0;i<9;i++){ reserve(8,i); reserve(i,8); }
    for(let i=0;i<8;i++){ reserve(8,n-1-i); reserve(n-1-i,8); }

    // place data bits, zig-zag
    let bitIdx=0; const bits=[]; codewords.forEach(cw=>{ for(let i=7;i>=0;i--) bits.push((cw>>i)&1); });
    let up=true;
    for(let col=n-1;col>0;col-=2){ if(col===6)col--; for(let i=0;i<n;i++){ const row=up?n-1-i:i; for(let c=0;c<2;c++){ const cc=col-c; if(m[row][cc]===null){ let v=bitIdx<bits.length?bits[bitIdx++]:0; if((row+cc)%2===0)v^=1; /* mask 0 */ m[row][cc]=v; } } } up=!up; }

    // format info for EC level M, mask 0 => bits 0b101010000010010
    const fmt=[1,0,1,0,1,0,0,0,0,0,1,0,0,1,0];
    for(let i=0;i<=5;i++)m[8][i]=fmt[i];
    m[8][7]=fmt[6]; m[8][8]=fmt[7]; m[7][8]=fmt[8];
    for(let i=9;i<15;i++)m[14-i][8]=fmt[i];
    for(let i=0;i<8;i++)m[8][n-1-i]=fmt[i];
    for(let i=8;i<15;i++)m[n-15+i][8]=fmt[i];
    return m;
  }

  function render(canvas, text, sizePx){
    const V = chooseVersion(new TextEncoder().encode(text).length);
    const ctx = canvas.getContext("2d");
    if (!V){ canvas.width=sizePx; canvas.height=sizePx; ctx.fillStyle="#fff"; ctx.fillRect(0,0,sizePx,sizePx); ctx.fillStyle="#ef4444"; ctx.font="14px sans-serif"; ctx.fillText("Text too long for QR", 12, sizePx/2); return; }
    const dataCW = buildBitStream(text, V);
    const all = interleave(dataCW, V);
    const m = buildMatrix(all, V);
    const n = V.size; const quiet=4; const total=n+quiet*2;
    const scale = Math.max(1, Math.floor(sizePx/total));
    const px = total*scale;
    canvas.width=px; canvas.height=px;
    ctx.fillStyle="#fff"; ctx.fillRect(0,0,px,px);
    ctx.fillStyle="#0e1420";
    for(let r=0;r<n;r++)for(let c=0;c<n;c++) if(m[r][c]) ctx.fillRect((c+quiet)*scale,(r+quiet)*scale,scale,scale);
  }

  return { render };
})();
