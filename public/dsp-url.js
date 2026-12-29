function unwrapPastedUrl(value){
  const text=String(value??"").trim();
  const markdown=text.match(/^\[([^\]]+)\]\((https:\/\/[^)\s]+)\)$/i);
  if(markdown)return markdown[2];
  return text.replace(/^<([^<>]+)>$/,"$1").trim();
}
function after(parts,names){
  for(const name of names){const i=parts.indexOf(name);if(i>=0&&parts[i+1])return parts[i+1];}
  return null;
}
export function detectTrackPlatform(value){
  const u=new URL(unwrapPastedUrl(value)),host=u.hostname.toLowerCase(),parts=u.pathname.split("/").filter(Boolean);
  if(u.protocol!=="https:"||u.username||u.password||u.port)throw new Error("Use a credential-free HTTPS track URL");
  if(["open.spotify.com","play.spotify.com"].includes(host)&&parts.includes("track")&&parts[parts.indexOf("track")+1])return "Spotify";
  if(["music.apple.com","itunes.apple.com","geo.music.apple.com"].includes(host)){
    const songIndex=parts.indexOf("song"),albumIndex=parts.indexOf("album");
    const isSongPath=songIndex>=0&&(albumIndex<0||songIndex<albumIndex);
    const firstSongPart=isSongPath?parts[songIndex+1]:null;
    const songId=isSongPath?(/^\d+$/.test(firstSongPart||"")?firstSongPart:parts[songIndex+2]):null;
    const albumId=albumIndex>=0?parts[albumIndex+2]:null;
    const trackQuery=u.searchParams.get("i");
    if(songId&&/^\d+$/.test(songId)){
      if(trackQuery&&(!/^\d+$/.test(trackQuery)||trackQuery!==songId))throw new Error("Apple Music song URL contains conflicting track identifiers");
      return "Apple Music";
    }
    if(albumId&&/^\d+$/.test(albumId)&&trackQuery&&/^\d+$/.test(trackQuery))return "Apple Music";
    if(albumId&&/^\d+$/.test(albumId))throw new Error("Apple Music album links identify a collection. Submit a track-specific song URL or an album URL with ?i={trackId}.");
  }
  if(["deezer.com","www.deezer.com"].includes(host)&&parts[0]==="track"&&parts[1])return "Deezer";
  if(["tidal.com","listen.tidal.com"].includes(host)&&parts.includes("track")&&parts[parts.indexOf("track")+1])return "TIDAL";
  if(host==="music.youtube.com"&&u.pathname==="/watch"&&u.searchParams.get("v"))return "YouTube Music";
  if(["audiomack.com","www.audiomack.com"].includes(host)&&parts.length>=2)return "Audiomack";
  if(["soundcloud.com","www.soundcloud.com","m.soundcloud.com"].includes(host)&&parts.length===2&&!["sets","likes","reposts","stream","discover"].includes(parts[1].toLowerCase()))return "SoundCloud";
  if(["music.amazon.com","music.amazon.co.uk"].includes(host)&&parts.includes("tracks")&&/^(?:B0|amzn1\.)/i.test(parts[parts.indexOf("tracks")+1]||""))return "Amazon Music";
  if(["boomplay.com","www.boomplay.com"].includes(host)&&after(parts,["song","songs","track"]))return "Boomplay";
  if(["anghami.com","www.anghami.com","play.anghami.com"].includes(host)&&after(parts,["song","songs","track"]))return "Anghami";
  if(["pandora.com","www.pandora.com"].includes(host)&&parts.includes("song")&&parts[parts.length-1])return "Pandora";
  if(["qobuz.com","www.qobuz.com"].includes(host)&&after(parts,["track"]))return "Qobuz";
  if(["napster.com","www.napster.com"].includes(host)&&after(parts,["track"]))return "Napster";
  if(["joox.com","www.joox.com"].includes(host)&&after(parts,["song","single"]))return "JOOX";
  if(host==="music.163.com"&&(u.searchParams.get("id")||after(parts,["song"])))return "NetEase Music";
  if(host==="y.qq.com"&&after(parts,["songDetail","song"]))return "QQ Music";
  if(["kugou.com","www.kugou.com"].includes(host)&&(after(parts,["song"])||parts[parts.length-1]))return "Kugou";
  if(["kuwo.cn","www.kuwo.cn"].includes(host)&&after(parts,["play_detail","playDetail"]))return "Kuwo";
  if(["gaana.com","www.gaana.com"].includes(host)&&parts.includes("song")&&parts[parts.length-1])return "Gaana";
  if(["jiosaavn.com","www.jiosaavn.com"].includes(host)&&parts.includes("song")&&parts[parts.length-1])return "JioSaavn";
  if(["wynk.in","www.wynk.in"].includes(host)&&parts.includes("song")&&parts[parts.length-1])return "Wynk";
  if(["mixcloud.com","www.mixcloud.com"].includes(host)&&parts.length===2)return "Mixcloud";
  if(["vk.com","music.vk.com"].includes(host)&&u.pathname.startsWith("/music/")&&parts[1])return "VK Music";
  if(["music.yandex.com","music.yandex.ru"].includes(host)&&after(parts,["track"]))return "Yandex Music";
  if(host.endsWith(".bandcamp.com")&&parts[0]==="track"&&parts[1])return "Bandcamp";
  if(["shazam.com","www.shazam.com"].includes(host)&&parts[0]==="song"&&parts[1])return "Shazam";
  throw new Error("Unsupported DSP or non-track URL");
}
