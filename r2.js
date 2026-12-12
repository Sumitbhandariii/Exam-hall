/* ExamEdge part: Cloudflare R2 for heavy files (set CFG.R2 = false to use Supabase storage again) */
CFG.R2 = true;
async function fileUrl(p, download) {
  if (p.file_path.startsWith("r2:")) {
    const { data, error } = await sb.functions.invoke("r2", { body: { action: "download", product_id: p.id, dl: !!download } });
    if (error || data?.error) throw new Error(data?.error || error.message);
    return data.url;
  }
  const { data, error } = await sb.storage.from("files").createSignedUrl(p.file_path, download ? 60 : 900, download ? { download: true } : undefined);
  if (error) throw error; return data.signedUrl;
}
async function dl(id) {
  const p = PS.find(x => x.id === id);
  try { location.href = await fileUrl(p, true); } catch (e) { toast(e.message); }
}
async function upFile(fl, btn) {
  const ext = fl.name.split(".").pop();
  if (!CFG.R2) { const p = crypto.randomUUID() + "." + ext; const { error } = await sb.storage.from("files").upload(p, fl); if (error) throw error; return p; }
  const { data, error } = await sb.functions.invoke("r2", { body: { action: "upload", ext } });
  if (error || data?.error) throw new Error(data?.error || error.message);
  await new Promise((ok, no) => {
    const x = new XMLHttpRequest(); x.open("PUT", data.url);
    x.upload.onprogress = e => { if (btn && e.lengthComputable) btn.textContent = "Uploading " + Math.round(e.loaded / e.total * 100) + "%"; };
    x.onload = () => x.status < 300 ? ok() : no(new Error("Upload failed (" + x.status + "). Check the R2 CORS settings."));
    x.onerror = () => no(new Error("Upload blocked. Check the R2 CORS settings and the secrets."));
    x.send(fl);
  });
  return data.key;
                                     }
