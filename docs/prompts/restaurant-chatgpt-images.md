# ChatGPT picture prompts for Nachschlag

21 pictures: 7 scenes and 14 dishes. They belong to [restaurant-website-prompt.md](restaurant-website-prompt.md).

## How to do it

1. Make all pictures in **one ChatGPT chat**, so they keep the same look.
2. Paste the **style text** first. Then send the picture prompts one by one.
3. Start with `scene-01`. If you like it, continue. The website takes its pink from this picture.
4. Download the original in the largest size, not a screenshot. Give it the file name from the list.
5. Put all pictures in one folder. Write its full path into the `IMAGE_FOLDER` line of the build prompt.

**Check every picture:** normal hands with five fingers, whole plates, no letters or logos, and only food that belongs to the dish. If something is wrong, write for example: "Same picture, but remove the nuts."

## Style text (send this first)

```
I need a series of photos for one restaurant website. Keep the same look in every picture. Don't create a picture yet; just confirm.

Look: realistic editorial food photography, natural, appetising and generous, not perfect or artificial. Soft daylight from the upper left, gentle short shadows, true colours, sharp focus. Modern German home cooking.

Table: matte linen tablecloth in one even rhubarb pink, about #F2B8BF, with only a very fine weave. No pattern and no strong folds.
Dishes: simple round stoneware in warm white, with slightly irregular edges.
Accent colours come from food and drinks: beetroot red, tomato, fresh green, butter yellow.

Never: text, letters, logos, watermarks, brand names, candles, dark moody backgrounds, wooden boards, slate, flower decorations, faces looking at the camera.
```

## Scenes

**`scene-01-hero-wide`**

```
Landscape format, as wide as possible (16:9 or 3:2), largest size. Camera exactly vertical, looking straight down on a table that fills the whole picture with the rhubarb-pink cloth. The left 45 percent is completely empty, evenly lit cloth, because a headline will stand there. On the right, a generous shared meal: beetroot salad, mashed potatoes with melted butter, roast chicken with lemon, green beans, a bowl of tomato and chickpea stew, bread, and two glasses of pink rhubarb spritzer. Some plates are cut off by the right, top and bottom edges. Two hands of different people reach in from the right, one taking a spoonful of mashed potatoes.
```

**`scene-02-hero-tall`**

```
The same table, light and dishes as the first picture, now in portrait format (2:3). The upper 45 percent is completely empty, evenly lit pink cloth. The meal stands in the lower part, some plates cut off by the edges. One hand reaches in from the right with a spoon.
```

**`scene-03-nachschlag`**

```
Landscape format 3:2. Close view from slightly above: a hand with a large ladle puts a second helping of mashed potatoes with melted butter onto a half-eaten plate. Another hand holds the plate out. Pink tablecloth, blurred background with other bowls. Warm, generous, lively. No faces.
```

**`scene-04-kitchen`**

```
Landscape format 3:2. Bright, tidy restaurant kitchen in daylight. The hands of a cook in a plain dark beetroot-red apron cut a braised pointed cabbage in half on a white board. Steam, a pan and fresh herbs nearby. No face, no lettering.
```

**`scene-05-room`**

```
Landscape format 3:2. A bright, empty neighbourhood restaurant just before opening. Long tables with rhubarb-pink linen cloths, simple light wooden chairs, off-white walls, one wall painted dark beetroot red, large windows, daylight from the left. Tables laid with white plates and simple glasses. Realistic size for about 48 guests, straight lines. No people, no signs or lettering.
```

**`scene-06-long-table`**

```
Landscape format, as wide as possible. Camera exactly vertical, looking straight down on a very long table with the pink cloth running from the left to the right edge. About ten people eat together; only hands and forearms are visible from both sides, with different skin tones and ages. They pass bowls, pour drinks and share bread. Relaxed celebration in daylight. Natural hands, no faces, no phones.
```

**`scene-07-outside`**

```
Landscape format 3:2. Quiet residential street in a western German city on a summer evening. Four small tables with rhubarb-pink cloths and simple chairs stand on the pavement in front of an old building with large restaurant windows. Warm light from inside, trees, no cars in front. No people, no readable signs, no lettering, no famous buildings.
```

## Dishes

Send this once before the first dish:

```
Now 14 single dishes, one picture each. Always exactly the same: square format, largest size, transparent background as PNG. Camera exactly vertical from above. One round warm-white stoneware plate or shallow round bowl, exactly in the centre, a perfect circle seen from above, fills about 85 percent of the picture and is completely visible. No cloth, no cutlery, no hands, no shadow outside the plate. Soft daylight from the upper left. Show only the food I describe and don't add garnishes: guests with allergies must be able to trust the picture. Just confirm for now.
```

Then one message for each dish:

| File name | Prompt |
| --- | --- |
| `dish-01-ofenbrot` | Thick slices of crusty sourdough bread with a small bowl of brown butter and coarse salt. No seeds. |
| `dish-02-rote-bete` | Beetroot wedges in dark red and yellow with thin apple slices, freshly grated white horseradish and a little dill. No cheese, no nuts, no cream. |
| `dish-03-gurkensalat` | Thinly sliced cucumber in a light yoghurt dressing with plenty of fresh dill. |
| `dish-04-linsensalat` | Small dark green lentils with radish slices, parsley and a glossy mustard dressing. No cheese, no nuts, no egg. |
| `dish-05-spitzkohl` | Half a braised pointed cabbage, dark and caramelised at the edges, with roasted chopped hazelnuts and lemon zest. No cheese, no cream. |
| `dish-06-kichererbsen` | Thick tomato stew with chickpeas, pieces of celery and carrot, fresh parsley and a little olive oil. No yoghurt, no cheese, no bread. |
| `dish-07-klopse` | Four light German meatballs (Königsberger Klopse) in a pale creamy caper sauce with capers and a little parsley. No potatoes. |
| `dish-08-haehnchen` | Golden roast chicken, a leg and a breast piece, with roasted lemon halves, tarragon and clear gravy. No side dish. |
| `dish-09-forelle` | A whole pan-fried trout with golden sliced almonds, melted butter and one lemon wedge, on a round plate. |
| `dish-10-knoedel` | Two round bread dumplings with creamy mushroom sauce, browned mushrooms and chives. |
| `dish-11-stampf` | Rustic mashed potatoes in a bowl with a deep well of melted butter in the middle. No herbs. |
| `dish-12-bohnen` | Bright green beans, shiny with lemon oil, with fine lemon zest. No nuts, no bacon, no sesame. |
| `dish-13-rote-gruetze` | Dark red berry compote with raspberries, redcurrants and cherries, with a spoonful of smooth pale oat cream. No biscuit, no mint. |
| `dish-14-schokokuchen` | One slice of flat, dark flourless chocolate cake with a cracked top and a little icing sugar. No berries, no nuts on top. |

If ChatGPT doesn't make a transparent background, use the picture anyway. The plate is round, so the website builder can cut it out.
