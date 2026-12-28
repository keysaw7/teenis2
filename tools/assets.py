"""Prépare les images et les sons du jeu à partir des originaux de `art/`.

    python3 -m venv /tmp/v && /tmp/v/bin/pip install pillow numpy
    /tmp/v/bin/python tools/assets.py          # ffmpeg est nécessaire pour les sons

- art/persos/<tenue>-<couleur>-<dos|face>.webp : planches de 40 cases de 320 × 320.
- art/portraits/<tenue>-<couleur>.webp : 3 poses de 960 × 1128 pour les menus.
- art/terrains/<map>-decor.webp : décor complet de 1380 × 2592, court compris.
- art/sons : boucles à reprendre.
"""
import json
import subprocess
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

import numpy as np
from PIL import Image, ImageFilter

ROOT = Path(__file__).resolve().parent.parent
ART = ROOT / "art"
PUBLIC = ROOT / "apps/client/public"
CELL = 320
FOOT = (160, 290)
SKINS = ("classic", "retro")
TEAMS = ("orange", "bleu")
MAPS = ("stade", "plage", "toits", "jungle", "banquise", "espace")

# L'adversaire est loin : sa planche peut être plus petite.
SCALE = {"dos": 1.0, "face": 0.8}

# Course, images 8 à 11 : poussée puis appui, (case d'origine, taille, décalage en x), et les deux mêmes en miroir
# pour l'autre jambe. Le décalage met la tête au milieu de la case : sinon le miroir la fait balancer à chaque pas.
# Les autres cases de course de l'original croisent les pieds. Les cases 8 et 12 sont dessinées trop grandes.
RUN = {
    ("classic", "dos"): [(13, 1, -4), (19, 1, -25)],
    # Seules les cases avec la même queue de cheval.
    ("retro", "dos"): [(12, .95, 0), (8, .95, 0)],
    ("classic", "face"): [(13, 1, -2), (8, .94, 0)],
    ("retro", "face"): [(13, 1, -4), (8, .94, -4)],
}
# Les images 12 à 15 n'existent plus dans les planches du jeu.
KEPT = [i for i in range(40) if i not in range(12, 16)]


def cell(sheet, index):
    x, y = index % 8 * CELL, index // 8 * CELL
    return sheet.crop((x, y, x + CELL, y + CELL))


def around_feet(image, scale, shift):
    """Redimensionne une case autour des pieds, puis la décale de `shift` pixels vers la droite."""
    small = image if scale == 1 else image.resize((round(CELL * scale),) * 2, Image.LANCZOS)
    out = Image.new("RGBA", (CELL, CELL))
    out.paste(small, (round(FOOT[0] * (1 - scale)) + shift, round(FOOT[1] * (1 - scale))))
    return out


# Zone du cou dans une case, de face, debout : du bleu y a débordé sur la peau de Rétro.
NECK = (slice(98, 136), slice(134, 190))


def clean_neck(blue, orange):
    """Reprend la peau du cou dans la planche orange : c'est le même dessin."""
    b, o = np.array(blue).astype(int), np.array(orange).astype(int)
    for index in range(40):
        if index in range(32, 36):
            continue
        y, x = index // 8 * CELL, index % 8 * CELL
        spot = (slice(NECK[0].start + y, NECK[0].stop + y), slice(NECK[1].start + x, NECK[1].stop + x))
        new, old = o[spot], b[spot]
        is_skin = (new[..., 0] - new[..., 2] > 70) & (new[..., 0] - new[..., 2] < 178) & (new[..., 0] > 110)
        is_blue = old[..., 2] > old[..., 0] - 10
        old[is_skin & is_blue] = new[is_skin & is_blue]
    return Image.fromarray(b.astype("uint8"))


def load_sheet(skin, team, facing):
    read = lambda color: Image.open(ART / f"persos/{skin}-{color}-{facing}.webp").convert("RGBA")
    if (skin, team, facing) == ("retro", "bleu", "face"):
        return clean_neck(read("bleu"), read("orange"))
    return read(team)


def frames_of(sheet, skin, facing):
    """Images du jeu, dans l'ordre de KEPT."""
    run = [around_feet(cell(sheet, index), scale, shift) for index, scale, shift in RUN[skin, facing]]
    run += [image.transpose(Image.FLIP_LEFT_RIGHT) for image in run]
    return [run[i - 8] if i in range(8, 12) else cell(sheet, i) for i in KEPT]


def pack(sizes, width):
    """Range les images par étagères, de la plus haute à la plus basse."""
    x = y = shelf = 0
    spots = {}
    for i in sorted(range(len(sizes)), key=lambda i: -sizes[i][1]):
        w, h = sizes[i]
        if x + w > width:
            x, y, shelf = 0, y + shelf, 0
        spots[i] = (x, y)
        x, shelf = x + w, max(shelf, h)
    return spots, y + shelf


def make_sheets(skin, facing):
    """Une planche sans vide par couleur, avec le même plan pour les deux."""
    size = round(CELL * SCALE[facing])
    teams = []
    for team in TEAMS:
        sheet = load_sheet(skin, team, facing)
        teams.append([f.resize((size, size), Image.LANCZOS) for f in frames_of(sheet, skin, facing)])
    boxes = []
    for pair in zip(*teams):
        alpha = np.maximum(*(np.array(f)[..., 3] for f in pair)) > 8
        ys, xs = np.where(alpha.any(1))[0], np.where(alpha.any(0))[0]
        boxes.append((int(xs[0]), int(ys[0]), int(xs[-1]) + 1, int(ys[-1]) + 1))
    sizes = [(b[2] - b[0] + 2, b[3] - b[1] + 2) for b in boxes]
    width, (spots, height) = min(((w, pack(sizes, w)) for w in range(900, 2000, 20)), key=lambda p: p[0] * p[1][1])
    for team, frames in zip(TEAMS, teams):
        out = Image.new("RGBA", (width, height))
        for i, frame in enumerate(frames):
            out.paste(frame.crop(boxes[i]), spots[i])
        out.save(PUBLIC / f"sprites/skins/{skin}-{team}-{facing}.webp", quality=80, method=4)
    data = {"frames": {str(KEPT[i]): {
        "frame": {"x": spots[i][0], "y": spots[i][1], "w": b[2] - b[0], "h": b[3] - b[1]},
        "trimmed": True, "rotated": False,
        "spriteSourceSize": {"x": b[0], "y": b[1], "w": b[2] - b[0], "h": b[3] - b[1]},
        "sourceSize": {"w": size, "h": size},
    } for i, b in enumerate(boxes)}}
    (PUBLIC / f"sprites/skins/{skin}-{facing}.json").write_text(json.dumps(data, separators=(",", ":")))
    return f"{skin}-{facing} {width}×{height}"


# Attente, victoire, déception. La réduction par deux ramène les pieds à (240, 540).
POSE_SIZE = (1440, 564)


def make_poses(skin, team):
    # Une seule palette par tenue : les aplats restent nets, sans contamination entre
    # les couleurs voisines, et les pixels hors tenue restent identiques dans les deux camps.
    poses = {}
    samples = Image.new("RGB", (POSE_SIZE[0], POSE_SIZE[1] * len(TEAMS)))
    for i, color in enumerate(TEAMS):
        path = ART / f"portraits/{skin}-{color}.webp"
        with Image.open(path) as sheet:
            if sheet.size != (2880, 1128) or sheet.mode != "RGBA":
                raise ValueError(f"{path} : planche RGBA de 2880 × 1128 attendue")
            poses[color] = sheet.resize(POSE_SIZE, Image.Resampling.BOX)
            samples.paste(poses[color], (0, i * POSE_SIZE[1]))

    palette = samples.quantize(colors=256)
    pose = poses[team]
    out = pose.convert("RGB").quantize(palette=palette, dither=Image.Dither.NONE)
    # Conserve les trois teintes exactes du jeu malgré la réduction de palette.
    colors = np.array(out.getpalette()).reshape(-1, 3)
    for rgb in [(10, 14, 30), (255, 124, 14), (26, 134, 255)]:
        colors[np.max(np.abs(colors - rgb), axis=1) <= 5] = rgb
    out.putpalette(colors.flatten().tolist())
    out = out.convert("RGB")
    out.putalpha(pose.getchannel("A"))
    out.save(PUBLIC / f"sprites/skins/{skin}-{team}-pose.webp", lossless=True, method=6)
    return f"{skin}-{team}-pose"


# Bas du panorama, juste au-dessus de la ligne de fond adverse.
HORIZON = 676
# Objet posé au bord du court, le même pour les six places.
PROP = (1160, 1160, 1352, 1316)


def make_map(name):
    decor = Image.open(ART / f"terrains/{name}-decor.webp").convert("RGB")
    decor.crop((0, 0, 1380, HORIZON)).save(PUBLIC / f"sprites/maps/{name}-fond.webp", quality=86, method=6)
    image = decor.crop(PROP)
    pixels = np.array(image).astype(int)
    h, w = pixels.shape[:2]
    # Le sol est uni : on le retire en partant des bords gauche, jusqu'au contour sombre de l'objet.
    ground = np.median(pixels[:, 2:10], axis=1)[:, None, :]
    near = np.abs(pixels - ground).max(2) < 9
    outside = np.zeros((h, w), bool)
    outside[:, 0] = near[:, 0]
    while True:
        grown = outside.copy()
        grown[1:] |= outside[:-1]
        grown[:-1] |= outside[1:]
        grown[:, 1:] |= outside[:, :-1]
        grown[:, :-1] |= outside[:, 1:]
        grown &= near
        if (grown == outside).all():
            break
        outside = grown
    # Coin de la barrière, qui passe derrière l'objet.
    outside[:60, w - 20:] = True
    outside[:110, w - 8:] = True
    alpha = Image.fromarray(((~outside) * 255).astype("uint8")).filter(ImageFilter.GaussianBlur(0.7))
    image.putalpha(alpha)
    image.save(PUBLIC / f"sprites/maps/{name}-objet.webp", quality=88, method=6)
    return name


def ffmpeg(*args, data=None):
    return subprocess.run(["ffmpeg", "-v", "error", "-y", *args], input=data, capture_output=True, check=True).stdout


def make_loop(name, overlap, filters):
    """Fond la fin de la boucle dans son début : plus de saut de volume quand elle recommence."""
    raw = ffmpeg("-i", str(ART / f"sons/{name}.mp3"), "-filter_complex", filters,
                 "-f", "f32le", "-ac", "1", "-ar", "48000", "-")
    sound = np.frombuffer(raw, np.float32)
    n = int(overlap * 48000)
    out = sound[:-n].copy()
    fade = np.sin(np.linspace(0, np.pi / 2, n))
    out[:n] = out[:n] * fade + sound[-n:] * fade[::-1]
    out *= 0.8 / np.abs(out).max()
    ffmpeg("-f", "f32le", "-ac", "1", "-ar", "48000", "-i", "pipe:0", "-b:a", "96k",
           str(PUBLIC / f"audio/{name}.mp3"), data=out.astype(np.float32).tobytes())
    return name


# Un haut-parleur de téléphone ne rend pas les graves : on ajoute à la nappe ses octaves supérieures.
OCTAVES = ("[0:a]asplit=3[a][b][c];[b]asetrate=96000,aresample=48000,atempo=0.5,volume=0.9[b2];"
           "[c]asetrate=192000,aresample=48000,atempo=0.5,atempo=0.5,volume=0.7[c2];"
           "[a][b2][c2]amix=inputs=3:normalize=0,highpass=f=90")


def main():
    with ThreadPoolExecutor() as pool:
        jobs = [pool.submit(make_sheets, s, f) for s in SKINS for f in SCALE]
        jobs += [pool.submit(make_poses, s, t) for s in SKINS for t in TEAMS]
        jobs += [pool.submit(make_map, m) for m in MAPS]
        jobs.append(pool.submit(make_loop, "ambiance-banquise", 3, "[0:a]anull"))
        jobs.append(pool.submit(make_loop, "ambiance-espace", 2, OCTAVES))
        for job in jobs:
            print(job.result())


if __name__ == "__main__":
    main()
