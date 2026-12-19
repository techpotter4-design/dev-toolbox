/* Community profile photo upload only.
   Avatar rendering and online presence are handled by community.js. */
(() => {
  "use strict";
  const URL = "https://xrkqcvhjbpwlimchkodo.supabase.co";
  const KEY = "sb_publishable_0EA48XrrGnfPE1Fh4Nw4vQ_wquyKdi2";
  const BUCKET = "community-media";
  const db = window.supabase.createClient(URL, KEY, {
    auth: { persistSession: true, autoRefreshToken: true }
  });
  const $ = id => document.getElementById(id);
  const toast = message => {
    const el = $("toast");
    if (!el) return;
    el.textContent = message;
    el.classList.add("show");
    clearTimeout(toast.timer);
    toast.timer = setTimeout(() => el.classList.remove("show"), 2600);
  };

  document.addEventListener("DOMContentLoaded", async () => {
    const input = $("profilePhotoInput");
    if (!input) return;
    const { data, error } = await db.auth.getUser();
    if (error) { console.error(error); return; }
    const user = data.user;
    if (!user) return;

    const profile = await db.from("community_profiles")
      .select("avatar_path")
      .eq("id", user.id)
      .maybeSingle();
    if (profile.error) { console.error(profile.error); return; }

    if (profile.data?.avatar_path) {
      const signed = await db.storage.from(BUCKET)
        .createSignedUrl(profile.data.avatar_path, 3600);
      if (!signed.error) {
        const box = $("profilePhotoPreview");
        if (box) box.innerHTML = `<img src="${signed.data.signedUrl}" alt="Your profile photo">`;
      }
    }

    input.addEventListener("change", async event => {
      const file = event.target.files?.[0];
      event.target.value = "";
      if (!file) return;
      if (!["image/jpeg", "image/png", "image/webp"].includes(file.type)) {
        toast("Choose a JPG, PNG or WebP image.");
        return;
      }
      if (file.size > 5 * 1024 * 1024) {
        toast("Profile photos must be 5 MB or smaller.");
        return;
      }

      const ext = file.type === "image/png" ? "png" :
        file.type === "image/webp" ? "webp" : "jpg";
      const path = `avatars/${user.id}/${crypto.randomUUID()}.${ext}`;
      const uploaded = await db.storage.from(BUCKET).upload(path, file, {
        upsert: false,
        contentType: file.type
      });
      if (uploaded.error) {
        toast(uploaded.error.message);
        return;
      }

      const saved = await db.from("community_profiles")
        .update({ avatar_path: path, updated_at: new Date().toISOString() })
        .eq("id", user.id);
      if (saved.error) {
        await db.storage.from(BUCKET).remove([path]);
        toast(saved.error.message);
        return;
      }

      const signed = await db.storage.from(BUCKET).createSignedUrl(path, 3600);
      if (!signed.error) {
        const box = $("profilePhotoPreview");
        if (box) box.innerHTML = `<img src="${signed.data.signedUrl}" alt="Your profile photo">`;
      }
      window.dispatchEvent(new CustomEvent("community:avatar-updated", {
        detail: { userId: user.id, avatarPath: path }
      }));
      toast("Profile photo updated.");
    });
  });
})();