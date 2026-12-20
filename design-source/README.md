# design-source

Source masters kept for reference. Nothing here is imported by the site or
copied into the build: `src/assets/` holds what the pages import, and `public/`
is copied to the site root as-is. To use one of these files on a page, export
the cut you need into `src/assets/` and import it there (`?responsive` for
photographs).

| File                    | What it is                                  | Cut into                                                |
| ----------------------- | ------------------------------------------- | ------------------------------------------------------- |
| `hero.png`, `hero2.png` | "@The CHRIS GREY" wordmarks, 1500px         | nothing in use                                          |
| `tcg3.png`              | "@thechrisgrey" spray-paint eye mark, 500px | nothing in use (`public/tcg.png` is the black version)  |
| `18d.png`, `mpb.png`    | script-lettering title marks, 1500px        | nothing in use                                          |
| `tvp.png`               | "Vector" script mark, 1500px                | nothing in use                                          |
| `ktoc.jpeg`             | generated illustration of books on a desk   | nothing in use                                          |
| `vet.jpeg`              | painted illustration of an old soldier      | nothing in use                                          |
| `horse-soldier.jpeg`    | in uniform on horseback, 1200x1600          | `src/assets/portrait-horseback-4x5.jpg` (/podcast host) |
| `logo.mp4`              | logo animation                              | nothing in use                                          |

The two illustrations are not photographs and should not lead a page: the site
shows real black-and-white photographs, chosen per page in `src/data/imagery.ts`.
