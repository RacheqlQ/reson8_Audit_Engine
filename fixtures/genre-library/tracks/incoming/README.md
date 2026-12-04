# Incoming track intake

Keep audio binaries in private storage; do not upload copyrighted or private masters into this repository.

For each incoming track, prepare:
1. One complete audio file (WAV preferred; FLAC or MP3 also accepted by the current uploaded-master decoder).
2. A SHA-256 checksum of that exact file.
3. A copy of `../../manifests/track-manifest.template.json` saved as `<track_id>.json` in `fixtures/genre-library/manifests/`.
4. Genre-label rows and section annotations using the templates in `fixtures/genre-library/annotations/`.
5. Confirmation that you have permission to use the audio for private analysis and reference evaluation.

Use a stable `track_id` and a new `version_id` for every materially different master/edit. Maximum accepted duration is 8:00. For arrangement reference evaluation, provide WAV if possible.
