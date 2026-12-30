# LandiBot

LandiBot is a trip planner that runs on your computer. Save places you want to visit, plan around existing reservations, and see how much travel time you need between stops.

[Run locally](#run-locally) · [Try the Kyoto demo](#try-the-kyoto-demo) · [Development guide](docs/setup.md)

![Kyoto sightseeing cards with Kiyomizu-dera and Ninenzaka selected and eight places saved](docs/screenshots/kyoto-sights.jpg)

## Run locally

You’ll need **Node.js 24.x** (24.15 or newer) and npm. Clone or download this repository, then run these commands from the project root.

```sh
npm ci --prefix server
npm ci --prefix web
npm run build --prefix web
npm start --prefix server
```

Open [LandiBot](http://127.0.0.1:48180) in your browser. The app opens in English, and you can try the sample trips without an account or API key.

Keep the terminal open while you plan. Press **Ctrl+C** to stop the server. To pick up where you left off, run `npm start --prefix server` again.

<details>
<summary><strong>Start your own trip</strong></summary>

Enter a destination and choose your dates. If your schedule is flexible, select **Duration only**. Add any bookings you already have, then select **Start exploring**. Save your favorites with the heart and choose **Plan my trip** to see your itinerary.

![New trip form for two travelers going from San Francisco to Kyoto, with optional fields for a budget, bookings, and travel preferences](docs/screenshots/new-trip.jpg)

</details>

## Try the Kyoto demo

Can you fit a pottery workshop and a tea ceremony into the same afternoon? Try it with the fictional bookings in **Kyoto in 5 days**. The demo links below work once [LandiBot is running](#run-locally).

### Pick your favorites

[Browse Kyoto](http://127.0.0.1:48180/#/trip/kyoto-2026/explore) and select **Experiences**. Use the left and right arrow keys to browse, or switch to **Grid view** to compare activities side by side. The pottery workshop and tea ceremony are already saved.

![A 90-minute pottery workshop in Higashiyama, flanked by cards for a wagashi workshop and a tea ceremony](docs/screenshots/kyoto-experiences.jpg)

### Check the travel time

Select **Replan** or [open the schedule conflict](http://127.0.0.1:48180/#/trip/kyoto-2026/conflict). Pottery ends at 3:30 p.m. and the tea room asks you to arrive by 3:45. Getting there takes an estimated 35 minutes, so you’d be **20 minutes late**.

![LandiBot compares the two activities and shows why a 4:05 p.m. arrival misses the tea ceremony](docs/screenshots/kyoto-schedule-conflict.jpg)

### Review the day

Choose **Keep pottery**, then **Apply and continue**. The tea ceremony stays in your alternatives. Open [the itinerary](http://127.0.0.1:48180/#/trip/kyoto-2026/itinerary) and select **Nov 19** to see the route from the pottery studio to Kiyomizu-dera and dinner in Gion.

![November 19 itinerary with pottery at 2 p.m., Kiyomizu-dera at 4 p.m., and dinner at 6:30 p.m. beside a route map](docs/screenshots/kyoto-itinerary.jpg)

Use the pencil icon to change times or reorder stops. The ticket icon opens your bookings, preparation checklist, and budget. Confirming the itinerary in LandiBot does not book or pay for anything.

## Data and optional services

- LandiBot stores trips and settings in a local SQLite database. **Reset demo trips** replaces your saved trips with the original examples.
- Live searches send destination queries to public map and photo services. Check opening hours, prices, and availability with each venue.
- Google Maps and email reminders are optional. Keep the local server running to receive reminders.

See [Local setup and development](docs/setup.md) for data locations, optional connections, and tests. The [React app](web/) and [Node.js server](server/) share TypeScript modules.

## License

LandiBot’s source code is available under the [MIT License](LICENSE).

This license does not cover images. The original permissions and license terms apply to each image, including resized copies and thumbnails. See [Photo credits and permissions](docs/photos.md) and [photos in the screenshots](docs/screenshots/README.md).
