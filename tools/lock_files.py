#!/usr/bin/env python3
"""Locks the card pictures and the starting collection for the website: locked/ (js/locked.js opens it with the code).

Anyone can download what's in locked/, and nobody can open it without the code, so the code must never go in this
repository. It's 12 letters and digits picked at random; a guess costs 600,000 rounds of SHA-256.
Run: python tools/lock_files.py pictures.bsvpics collection.json code.txt    (a new code is made if code.txt isn't there)
 or: python tools/lock_files.py add tracker tracker.json code.txt            (one more file, the rest left as they are, so
                                                                              nobody's phone fetches the pictures again)
Needs: pip install cryptography
"""
import base64, hashlib, json, os, re, secrets, struct, sys

from cryptography.hazmat.primitives.ciphers.aead import AESGCM

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..")
ROUNDS, PART = 600000, 2 * 1024 * 1024
LETTERS = "0123456789ABCDEFGHJKMNPQRSTVWXYZ"   # (no I, L, O or U: nothing to mix up)


def new_code():
    c = "".join(secrets.choice(LETTERS) for _ in range(12))
    return "-".join(c[i:i + 4] for i in range(0, 12, 4))


def parts(path):
    """The picture file cut into smaller ones, each a picture file of its own: [(pictures, bytes)]"""
    with open(path, "rb") as f:
        data = f.read()
    if data[:8] != b"BSVPICS1":
        raise SystemExit("That isn't a picture file")
    size = struct.unpack("<I", data[8:12])[0]
    index, at = json.loads(data[12:12 + size])["pics"], 12 + size
    out, now, body = [], [], b""

    def done():
        head = json.dumps({"v": 1, "pics": now}, separators=(",", ":")).encode()
        out.append((len(now), b"BSVPICS1" + struct.pack("<I", len(head)) + head + body))
    for pid, start, n, sim in index:
        if now and len(body) + n > PART:
            done()
            now, body = [], b""
        now.append([pid, len(body), n, sim])
        body += data[at + start:at + start + n]
    if now:
        done()
    return out


def add(name, data, code, out):
    """One more locked file, with the lock the others have"""
    with open(os.path.join(out, "index.json"), encoding="utf-8") as f:
        index = json.load(f)
    key = AESGCM(hashlib.pbkdf2_hmac("sha256", re.sub("[^0-9A-Z]", "", code.upper()).encode(), base64.b64decode(index["salt"]), index["iter"], 32))
    check = base64.b64decode(index["check"])
    key.decrypt(check[:12], check[12:], b"check")   # (the wrong code stops here)
    iv, file = secrets.token_bytes(12), name + ".bin"
    with open(os.path.join(out, file), "wb") as f:
        f.write(iv + key.encrypt(iv, data, file.encode()))
    index[name] = file
    with open(os.path.join(out, "index.json"), "w", encoding="utf-8") as f:
        json.dump(index, f, indent=0)


def lock(pictures, collection, code, out):
    salt = secrets.token_bytes(16)
    key = AESGCM(hashlib.pbkdf2_hmac("sha256", re.sub("[^0-9A-Z]", "", code.upper()).encode(), salt, ROUNDS, 32))

    def seal(name, data):
        iv = secrets.token_bytes(12)
        return iv + key.encrypt(iv, data, name.encode())
    os.makedirs(out, exist_ok=True)
    for f in os.listdir(out):
        os.remove(os.path.join(out, f))
    b64 = lambda b: base64.b64encode(b).decode()
    index = {"v": 1, "salt": b64(salt), "iter": ROUNDS, "check": b64(seal("check", b"Bella Sara Vault")), "start": "", "pics": 0, "parts": []}

    def put(name, data):
        sealed = seal(name, data)
        with open(os.path.join(out, name), "wb") as f:
            f.write(sealed)
        return hashlib.sha256(sealed).hexdigest()[:12]
    if collection:
        json.loads(collection)
        index["start"] = "start.bin"
        put("start.bin", collection)
    for i, (n, data) in enumerate(parts(pictures), 1):
        name = "part%02d.bin" % i
        index["parts"].append([name, n, put(name, data)])
        index["pics"] += n
    with open(os.path.join(out, "index.json"), "w", encoding="utf-8") as f:
        json.dump(index, f, indent=0)
    return index


if __name__ == "__main__":
    if sys.argv[1] == "add":
        with open(sys.argv[3], "rb") as f, open(sys.argv[4]) as c:
            add(sys.argv[2], f.read(), c.read().strip(), os.path.join(ROOT, "locked"))
        print("Added", sys.argv[2])
        sys.exit()
    pics, coll, codefile = sys.argv[1:4]
    if not os.path.exists(codefile):
        with open(codefile, "w") as f:
            f.write(new_code() + "\n")
    with open(codefile) as f:
        code = f.read().strip()
    if len(re.sub("[^0-9A-Z]", "", code)) < 12:
        raise SystemExit("The code is too short")
    with open(coll, "rb") as f:
        d = lock(pics, f.read(), code, os.path.join(ROOT, "locked"))
    print("Locked %d pictures in %d parts, and the collection" % (d["pics"], len(d["parts"])))
