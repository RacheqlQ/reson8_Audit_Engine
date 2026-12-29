function unwrapPastedUrl(value){
  const text=String(value??"").trim();
  const markdown=text.match(/^\[([^\]]+)\]\((https:\/\/[^)\s]+)\)$/i);
  if(markdown)return markdown[2];
  return text.replace(/^<([^<>]+)>$/,"$1").trim();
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
  if(["soundcloud.com","www.soundcloud.com","m.soundcloud.com"].includes(host)&&parts.length===2&&!parts.some(x=>["sets","likes","reposts"].includes(x)))return "SoundCloud";
  if(host.startsWith("music.amazon.")&&parts.some(x=>["tracks","track","songs","song"].includes(x)))return "Amazon Music";
  if(["boomplay.com","www.boomplay.com"].includes(host)&&parts.some(x=>x==="song"))return "Boomplay";
  if(["anghami.com","www.anghami.com","play.anghami.com"].includes(host)&&parts.some(x=>x==="song"))return "Anghami";
  if(["joox.com","www.joox.com"].includes(host)&&parts.some(x=>x==="song"))return "JOOX";
  if(["kugou.com","www.kugou.com"].includes(host)&&parts.some(x=>x==="song"))return "KuGou";
  if(["gaana.com","www.gaana.com"].includes(host)&&parts.some(x=>x==="song"))return "Gaana";
  if(["jiosaavn.com","www.jiosaavn.com"].includes(host)&&parts.some(x=>x==="song"))return "JioSaavn";
  if(["shazam.com","www.shazam.com"].includes(host)&&parts.some(x=>x==="song"))return "Shazam";
  if(["pandora.com","www.pandora.com","qobuz.com","www.qobuz.com","napster.com","www.napster.com"].includes(host)&&parts.some(x=>["track","song"].includes(x)))return host.includes("pandora")?"Pandora":host.includes("qobuz")?"Qobuz":"Napster";
  if(host==="music.163.com"&&parts.includes("song")&&u.searchParams.get("id"))return "NetEase Cloud Music";
  if(host==="y.qq.com"&&parts.some(x=>["songDetail","song"].includes(x)))return "QQ Music";
  if(["kuwo.cn","www.kuwo.cn"].includes(host)&&parts.includes("play_detail"))return "Kuwo";
  if(host==="wynk.in"&&parts[0]==="music"&&parts[1]==="song")return "Wynk";
  if(["mixcloud.com","www.mixcloud.com"].includes(host)&&parts.length===2&&!["discover","live"].includes(parts[0]))return "Mixcloud";
  if(["vk.com","music.vk.com"].includes(host)&&parts[0]==="music"&&parts[1]?.startsWith("audio"))return "VK Music";
  if(["music.yandex.com","music.yandex.ru"].includes(host)&&parts.includes("track"))return "Yandex Music";
  if((host==="bandcamp.com"||host==="www.bandcamp.com"||host.endsWith(".bandcamp.com"))&&parts.includes("track"))return "Bandcamp";
  throw new Error("Unsupported DSP or non-track URL");
}
