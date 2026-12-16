I left the window open last night. When I drew the curtains, a row of **tiny drops** lined the sill. At the tip of a mint leaf, one last drop was hanging on.

![A pot of mint on the windowsill overlooking a lake, hills and birds in the rain](/rain-window.svg#width=640 'At 6:30 the lake was already bright, though the rain was still falling.')

## How much rain did the mint catch?

> On the lake, each drop draws a circle.\
> In the pot, would the drops add up to a cup?

I crossed ~~water the mint~~ off my calendar and pencilled in _measure the rain_.

### A windowsill experiment

I gathered three things.

- A straight-sided glass
- A ruler
- An old notebook with two columns on the first page
  - Time of observation
  - Water depth

1. Put the glass on the terrace, clear of the dripping eaves.
2. Record the water level every half hour.
3. Measure the diameter of the pot when the rain stops.

| Time  | Depth (mm) | Outside the window         |
| :---- | ---------: | :------------------------- |
| 06:30 |          0 | First drops                |
| 07:00 |          3 | Birds shelter in the trees |
| 07:30 |          8 | Light spreads on the lake  |
| 08:00 |         10 | The rain stops             |

::: tip
The last reading gives the total rainfall. Each measurement includes the water from the previous intervals.
:::

## From millimetres to millilitres

The radius of the pot was $r = 8\,\text{cm}$ and the rain was $h = 1\,\text{cm}$ deep. If the pot caught every drop that fell inside its rim, the volume would be

$$
V = \pi r^2 h = 64\pi \approx 201\,\text{cm}^3
$$

I wrote a small function so that next time I can change `radius` and `rain` to try it with a different pot.

```js
function rainwater(radius, rain) {
  const depth = rain / 10
  return Math.round(Math.PI * radius ** 2 * depth)
}

console.log(rainwater(8, 10)) // 201
```

::: details Why divide by 10?
The ruler measures rain in millimetres and the pot radius is in centimetres. Converting 10 millimetres to 1 centimetre gives a volume in cubic centimetres. Each cubic centimetre holds exactly one millilitre.
:::

### Will the mint need water tomorrow?

```mermaid
graph TD
  A[Feel the soil] --> B{Is the surface dry?}
  B -->|Yes| C[Water the mint]
  B -->|No| D[Check again tomorrow]
```

---

The morning shower had given the mint **a small cup of water**. As I closed the notebook, the last drop finally fell from the leaf into the soil.

[Browse the archive](/archive)
