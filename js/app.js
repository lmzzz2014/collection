(function () {
  const $ = selector => document.querySelector(selector);
  const $$ = selector => [...document.querySelectorAll(selector)];
  let records = [], selected = new Map(), searchFilter = "all";
  const newInStorageKey = "collection-new-in-audio-v1";
  let newIn = new Set();
  try { newIn = new Set(JSON.parse(localStorage.getItem(newInStorageKey) || "[]")); } catch (error) {}
  const fields = [["Production","production"],["Date","date"],["Master","master"],["Cast","cast"],["Notes","notes"],["My Notes","mynotes"]];
  const esc = value => String(value ?? "").replace(/[&<>"']/g, ch => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[ch]));
  const truthy = value => /^(true|yes|y|✓)$/i.test(String(value || "").trim());
  const hasNftRestriction = value => {
    const text = String(value || "").trim();
    return !!text && !/^(false|no|none|n)$/i.test(text);
  };
  const isVideo = r => r.kind === "video";
  const showName = r => r.concertTitle || r.show || "Untitled recording";
  const searchable = r => Object.values(r).join(" ").toLowerCase();
  const newInKey = r => JSON.stringify([showName(r),r.production,r.date,r.master,r.tracking,r.type,r.size].map(value=>String(value || "").trim()));
  function saveNewIn() { try { localStorage.setItem(newInStorageKey,JSON.stringify([...newIn])); } catch (error) {} }
  function updateNewIn() {
    const rows=records.filter(r=>!isVideo(r)&&newIn.has(newInKey(r))).sort((a,b)=>showName(a).localeCompare(showName(b),undefined,{sensitivity:"base"}));
    $("#new-in-count").textContent=rows.length;
    $("#new-in-items").innerHTML=rows.length?rows.map(r=>'<div class="selected-item"><span>'+esc(showName(r))+' — '+esc([r.production,r.date,r.master].filter(Boolean).join(" · "))+'</span><button data-remove-new-in="'+esc(r._id)+'">Remove</button></div>').join(""):'<div class="empty">No new audio recordings marked.</div>';
  }
  function status(message, state="") { const el=$("#source-status"); el.className="source-status "+state; el.innerHTML="<i></i>"+esc(message); }
  function groupByTitle(list) {
    const map = new Map();
    list.forEach(r => { const key=showName(r); if(!map.has(key)) map.set(key,[]); map.get(key).push(r); });
    const sortTitle = title => title.replace(/^the\s+/i, "").trim();
    const pinned = ["the phantom of the opera","les misérables"];
    return [...map.entries()].sort((a,b)=>{
      const rank = title => {
        const normalized = title.toLowerCase();
        const index = pinned.indexOf(normalized);
        return index < 0 ? pinned.length : index;
      };
      const byPinned = rank(a[0]) - rank(b[0]);
      if (byPinned) return byPinned;
      const byMainTitle = sortTitle(a[0]).localeCompare(sortTitle(b[0]),undefined,{sensitivity:"base"});
      return byMainTitle || a[0].localeCompare(b[0],undefined,{sensitivity:"base"});
    });
  }
  function detailHTML(r) {
    const lines=fields.filter(([,key])=>r[key]).map(([label,key])=>'<div class="detail"><strong>'+label+':</strong> '+esc(r[key]).replace(/\n/g,"<br>")+'</div>').join("");
    const tags=[r.type,r.tracking,r.size,hasNftRestriction(r.nft)?(r.nft === "true" ? "NFT restricted" : r.nft):"",r.gift].filter(Boolean);
    return '<div class="record-details" hidden>'+lines+(tags.length?'<div class="tags">'+tags.map(t=>'<span class="tag">'+esc(t)+'</span>').join("")+'</div>':"")+'</div>';
  }
  function recordHTML(r) {
    const title=showName(r);
    const meta=[r.production,r.date,r.master].filter(Boolean).join(" · ");
    const checked=selected.has(r._id)?"checked":"";
    const marked=!isVideo(r)&&newIn.has(newInKey(r));
    const newInButton=!isVideo(r)?'<button class="new-in-toggle" data-toggle-new-in="'+esc(r._id)+'">'+(marked?"New In ✓":"＋ New In")+'</button>':"";
    return '<article class="record"><div class="record-row"><input class="record-check" type="checkbox" data-select="'+esc(r._id)+'" '+checked+'><button class="record-main" data-open-record><span class="record-title">'+esc(title)+'</span><span class="record-sub">'+esc(meta)+'</span></button>'+newInButton+'<button class="record-open" data-open-record aria-label="Show details">⌄</button></div>'+detailHTML(r)+'</article>';
  }
  function concertGroupsHTML(items) {
    return groupByTitle(items).map(([title,rows])=>{
      const kind = isVideo(rows[0]) ? "video" : "audio";
      return '<section class="concert-group"><div class="concert-head"><button class="concert-toggle" data-toggle-concert>'+esc(title)+'</button><span class="concert-count">'+rows.length+'</span><button class="group-select" data-select-group="'+esc(title)+'" data-group-kind="'+kind+'">Select show</button></div><div class="concert-body" hidden>'+rows.map(recordHTML).join("")+'</div></section>';
    }).join("");
  }
  function listHTML(list, keepConcertGroup=false) {
    if(!list.length) return '<div class="empty">No recordings found.</div>';
    const concerts = keepConcertGroup ? list.filter(r=>r.isConcert) : [];
    const regular = keepConcertGroup ? list.filter(r=>!r.isConcert) : list;
    const concertGroup = concerts.length ? '<section class="group concert-container"><div class="group-head"><button class="group-toggle" data-toggle-group>Concert</button><span class="group-count">'+concerts.length+'</span></div><div class="group-body" hidden>'+concertGroupsHTML(concerts)+'</div></section>' : "";
    const groups = groupByTitle(regular).map(([title,items])=>{
      const kind = isVideo(items[0]) ? "video" : "audio";
      const content = items.map(recordHTML).join("");
      return '<section class="group"><div class="group-head"><button class="group-toggle" data-toggle-group>'+esc(title)+'</button><span class="group-count">'+items.length+'</span><button class="group-select" data-select-group="'+esc(title)+'" data-group-kind="'+kind+'">Select show</button></div><div class="group-body" hidden>'+content+'</div></section>';
    }).join("");
    return concertGroup + groups;
  }
  function updateCounts() {
    const audio=records.filter(r=>!isVideo(r)), video=records.filter(isVideo);
    $("#audio-total").textContent=audio.length; $("#video-total").textContent=video.length;
    $("#show-total").textContent=new Set(records.map(showName)).size;
    $("#audio-subtitle").textContent=audio.length+" recordings · "+groupByTitle(audio).length+" show titles";
    $("#video-subtitle").textContent=video.length+" recordings · "+groupByTitle(video).length+" show titles";
  }
  function renderAll() {
    const audio=records.filter(r=>!isVideo(r)), video=records.filter(isVideo);
    $("#audio-list").innerHTML=listHTML(audio,true); $("#video-list").innerHTML=listHTML(video);
    runSearch();
  }
  const quickNameGroups = [
    ["Rosalie Craig","Hadley Fraser","Steve Barton","Rebecca Caine","Earl Carpenter","Chumisa Dornford-May","Holly-Anne Hull","Samantha Barks","Stephanie J. Block","Kerry Ellis"],
    ["Caissie Levy","Carrie Hope Fletcher"],
    ["Katie Rose Clarke","Lisanne Clémence Veeneman","Rachel Zegler","Stephanie McKeon"]
  ];
  function renderQuickNames() {
    $("#quick-names").innerHTML=quickNameGroups.map(group=>'<div class="quick-name-group">'+group.map(name=>'<button class="quick-name" data-copy-name="'+esc(name)+'">'+esc(name)+'</button>').join("")+'</div>').join("")+'<p id="quick-name-feedback" class="quick-name-feedback small"></p>';
  }
  function runSearch() {
    const query=$("#search-input").value.trim().toLowerCase();
    const source=records.filter(r=>searchFilter==="all"||(searchFilter==="video"?isVideo(r):!isVideo(r)));
    const matches=query?source.filter(r=>searchable(r).toLowerCase().includes(query)):[];
    $("#search-summary").textContent=query?matches.length+" matching recordings":"";
    $("#search-results").innerHTML=query?listHTML(matches):"";
    $("#quick-names").hidden=!!query;
  }
  function showView(name) {
    $$(".view").forEach(v=>v.classList.toggle("active",v.id===name+"-view"));
    $$(".nav-link").forEach(b=>b.classList.toggle("active",b.dataset.view===name));
    if(name==="home") window.scrollTo({top:0,behavior:"smooth"});
  }
  async function refresh() {
    status("Loading the published list…");
    try {
      const result=await window.GZYLZ_DATA.load();
      records=result.records;
      updateCounts(); renderAll(); updateSelection(); updateNewIn();
      status("List loaded", "ok");
      $("#updated-at").textContent="Fetched "+result.loadedAt.toLocaleString();
    } catch(error) {
      status("Could not load the list", "error");
      $("#updated-at").textContent=error.message;
      $("#audio-list").innerHTML=$("#video-list").innerHTML='<div class="empty">'+esc(error.message)+'</div>';
      $("#search-results").innerHTML='<div class="empty">The source could not be read. If this is a CORS restriction, we will connect a small Google Apps Script endpoint next.</div>';
    }
  }
  function selectVisible(kind) {
    const targets = records.filter(r=>kind==="all"||(kind==="video")===isVideo(r));
    const allSelected = targets.length && targets.every(r=>selected.has(r._id));
    targets.forEach(r=>allSelected?selected.delete(r._id):selected.set(r._id,r));
    updateSelection();
  }
  function selectGroup(title, kind) {
    const targets = records.filter(r=>showName(r)===title && (kind==="video")===isVideo(r));
    const allSelected = targets.length && targets.every(r=>selected.has(r._id));
    targets.forEach(r=>allSelected?selected.delete(r._id):selected.set(r._id,r));
    updateSelection();
  }
  function updateSelection() {
    $("#selection-count").textContent=selected.size;
    $("#selection-items").innerHTML=selected.size?[...selected.values()].map(r=>'<div class="selected-item"><span><b>['+(isVideo(r)?"Video":"Audio")+']</b> '+esc(showName(r))+' — '+esc([r.production,r.date,r.master].filter(Boolean).join(" · "))+'</span><button data-remove="'+esc(r._id)+'">Remove</button></div>').join(""):'<div class="empty">Nothing selected yet.</div>';
    $$("[data-select]").forEach(input=>input.checked=selected.has(input.dataset.select));
    $$("[data-select-all]").forEach(button=>{
      const targets=records.filter(r=>button.dataset.selectAll==="all"||(button.dataset.selectAll==="video")===isVideo(r));
      button.textContent=targets.length&&targets.every(r=>selected.has(r._id))?"Deselect all":"Select all";
    });
    $$("[data-select-group]").forEach(button=>{
      const targets=records.filter(r=>showName(r)===button.dataset.selectGroup&&(button.dataset.groupKind==="video")===isVideo(r));
      button.textContent=targets.length&&targets.every(r=>selected.has(r._id))?"Deselect show":"Select show";
    });
  }
  document.addEventListener("click",event=>{
    const copyName=event.target.closest("[data-copy-name]"); if(copyName){
      const name=copyName.dataset.copyName;
      navigator.clipboard.writeText(name).then(()=>{$("#quick-name-feedback").textContent="Copied: "+name;}).catch(()=>{$("#quick-name-feedback").textContent="Clipboard access is unavailable in this browser.";});
      return;
    }
    const view=event.target.closest("[data-view]"); if(view){showView(view.dataset.view);return;}
    if(event.target.closest("#refresh-button")){refresh();return;}
    if(event.target.closest("#open-selection")){$("#selection-dialog").showModal();updateSelection();return;}
    if(event.target.closest("#close-selection")){$("#selection-dialog").close();return;}
    if(event.target.closest("#open-new-in")){$("#new-in-dialog").showModal();updateNewIn();return;}
    if(event.target.closest("#close-new-in")){$("#new-in-dialog").close();return;}
    const toggleNewIn=event.target.closest("[data-toggle-new-in]");
    if(toggleNewIn){
      const row=records.find(r=>r._id===toggleNewIn.dataset.toggleNewIn);
      if(row){const key=newInKey(row);if(newIn.has(key))newIn.delete(key);else newIn.add(key);saveNewIn();toggleNewIn.textContent=newIn.has(key)?"New In ✓":"＋ New In";updateNewIn();}
      return;
    }
    const removeNewIn=event.target.closest("[data-remove-new-in]");
    if(removeNewIn){
      const row=records.find(r=>r._id===removeNewIn.dataset.removeNewIn);
      if(row){newIn.delete(newInKey(row));saveNewIn();updateNewIn();$("[data-toggle-new-in]").filter(button=>button.dataset.toggleNewIn===row._id).forEach(button=>button.textContent="＋ New In");}
      return;
    }
    const remove=event.target.closest("[data-remove]");if(remove){selected.delete(remove.dataset.remove);updateSelection();return;}
    const concert=event.target.closest("[data-toggle-concert]");if(concert){const section=concert.closest(".concert-group");const body=section.querySelector(".concert-body");body.hidden=!body.hidden;section.classList.toggle("open",!body.hidden);return;}
    const group=event.target.closest("[data-toggle-group]");if(group){const section=group.closest(".group");const body=section.querySelector(".group-body");body.hidden=!body.hidden;section.classList.toggle("open",!body.hidden);return;}
    const recordButton=event.target.closest("[data-open-record]");if(recordButton){const details=recordButton.closest(".record").querySelector(".record-details");details.hidden=!details.hidden;return;}
    const expand=event.target.closest("[data-expand]");
    if(expand){
      const roots=expand.dataset.expand==="all"?["#audio-list","#video-list"]:[expand.dataset.expand==="audio"?"#audio-list":"#video-list"];
      const bodies=roots.flatMap(root=>$(root+" .group-body, "+root+" .concert-body"));
      const open=bodies.some(b=>b.hidden);
      bodies.forEach(b=>{b.hidden=!open;b.closest(".group, .concert-group").classList.toggle("open",open);});
      expand.textContent=open?(expand.dataset.expand==="all"?"Collapse all":"Collapse all groups"):(expand.dataset.expand==="all"?"Expand all":"Expand all groups");
      return;
    }
    const groupSelect=event.target.closest("[data-select-group]");
    if(groupSelect){selectGroup(groupSelect.dataset.selectGroup,groupSelect.dataset.groupKind);return;}
    const selectAll=event.target.closest("[data-select-all]");
    if(selectAll){selectVisible(selectAll.dataset.selectAll);return;}
    const chip=event.target.closest("[data-filter]");if(chip){searchFilter=chip.dataset.filter;$$("[data-filter]").forEach(c=>c.classList.toggle("active",c===chip));runSearch();}
  });
  document.addEventListener("change",event=>{
    const input=event.target.closest("[data-select]");if(!input)return;
    const row=records.find(r=>r._id===input.dataset.select);if(input.checked&&row)selected.set(row._id,row);else selected.delete(input.dataset.select);updateSelection();
  });
  $("#search-input").addEventListener("input",runSearch);
  $("#audio-search").addEventListener("input",e=>{$("#audio-list").innerHTML=listHTML(records.filter(r=>!isVideo(r)&&searchable(r).toLowerCase().includes(e.target.value.toLowerCase())),true);updateSelection();});
  $("#video-search").addEventListener("input",e=>{$("#video-list").innerHTML=listHTML(records.filter(r=>isVideo(r)&&searchable(r).toLowerCase().includes(e.target.value.toLowerCase())));updateSelection();});
  $("#clear-selection").addEventListener("click",()=>{selected.clear();updateSelection();});
  $("#clear-new-in").addEventListener("click",()=>{newIn.clear();saveNewIn();updateNewIn();$("[data-toggle-new-in]").forEach(button=>button.textContent="＋ New In");});
  $("#copy-new-in").addEventListener("click",async()=>{
    const rows=records.filter(r=>!isVideo(r)&&newIn.has(newInKey(r))).sort((a,b)=>showName(a).localeCompare(showName(b),undefined,{sensitivity:"base"}));
    const lines=rows.map(r=>[showName(r),r.production,r.date,r.master].filter(Boolean).join(" - "));
    try{await navigator.clipboard.writeText(lines.join("\n"));$("#new-in-feedback").textContent="Copied "+lines.length+" recordings!";}catch(error){$("#new-in-feedback").textContent="Clipboard access is unavailable in this browser.";}
  });
  $("#copy-selection").addEventListener("click",async()=>{
    const kinds=["audio","video"];
    const selectedRows=records.filter(r=>selected.has(r._id));
    const hasAudio=selectedRows.some(r=>!isVideo(r));
    const hasVideo=selectedRows.some(isVideo);
    const separateKinds=hasAudio&&hasVideo;
    const format=$("#copy-format").value;
    const sections=kinds.map(kind=>{
      const rows=selectedRows.filter(r=>(kind==="video")===isVideo(r)).sort((a,b)=>{
        const titleA=showName(a), titleB=showName(b);
        const sortTitle=title=>title.replace(/^the\s+/i,"").trim();
        return sortTitle(titleA).localeCompare(sortTitle(titleB),undefined,{sensitivity:"base"}) || titleA.localeCompare(titleB,undefined,{sensitivity:"base"});
      });
      const lines=rows.map(r=>{
        if(format==="simple") {
          return [showName(r),r.production,r.date,r.master].filter(Boolean).join(" - ");
        }
        const parts=[showName(r),r.production,r.date,r.master];
        if(kind==="video") parts.push(r.type,r.size);
        const nft=hasNftRestriction(r.nft)?" ["+(r.nft==="true"?"restricted":String(r.nft).replace(/^NFT\s*:?[ ]*/i,""))+"]":"";
        return parts.filter(Boolean).join(" | ")+nft;
      });
      if(!lines.length) return "";
      return (separateKinds?"["+kind.toUpperCase()+"]\n":"")+lines.join("\n\n");
    }).filter(Boolean);
    try{await navigator.clipboard.writeText(sections.join("\n\n"));$("#copy-feedback").textContent="Copied!";}catch(e){$("#copy-feedback").textContent="Clipboard access is unavailable in this browser.";}
  });
  renderQuickNames();
  refresh();
})();