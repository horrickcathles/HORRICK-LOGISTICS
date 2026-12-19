import { describe, expect, it } from "vitest";
import { classify } from "../intel/classify";
import { decodeEntities, parseFeed, parseGdelt, shorten, toText } from "../intel/rss";

const RSS = `<?xml version="1.0" encoding="UTF-8"?><rss version="2.0" xmlns:dc="http://purl.org/dc/elements/1.1/"><channel><title>The Loadstar</title>
<item><title>New York wants Amazon to control the parcel, not the driver</title><link>https://theloadstar.com/new-york-wants-amazon/</link>
<dc:creator><![CDATA[Alex Lennane]]></dc:creator><pubDate>Fri, 18 Dec 2026 06:49:44 +0000</pubDate><category><![CDATA[Road]]></category><category><![CDATA[Last mile]]></category>
<description><![CDATA[<p>The state&#8217;s new rule &amp; what it means&hellip; <a href="x">Read more</a></p>]]></description></item>
<item><title>Bad link</title><link>javascript:alert(1)</link></item>
<item><title><![CDATA[Port of Dar es Salaam &amp; the Central Corridor]]></title><link>https://example.com/dar</link><pubDate>not a date</pubDate></item>
</channel></rss>`;

const ATOM = `<feed xmlns="http://www.w3.org/2005/Atom"><entry><title>Hydrogen trucks in Kenya</title><link rel="alternate" href="https://example.com/h2"/><published>2026-12-17T10:00:00Z</published><summary>Pilot starts &lt;b&gt;soon&lt;/b&gt;</summary><author><name>Jane</name></author><category term="Energy"/></entry></feed>`;

describe("feed reader", () => {
  it("reads RSS items as plain text with ISO dates", () => {
    const items = parseFeed(RSS);
    expect(items).toHaveLength(2);
    expect(items[0]).toMatchObject({
      title: "New York wants Amazon to control the parcel, not the driver",
      url: "https://theloadstar.com/new-york-wants-amazon/",
      published: "2026-12-18T06:49:44.000Z",
      author: "Alex Lennane",
      categories: ["Road", "Last mile"],
    });
    expect(items[0].summary).toBe("The state’s new rule & what it means… Read more");
    expect(items[1].title).toBe("Port of Dar es Salaam & the Central Corridor");
    expect(items[1].published).toBeNull();
  });

  it("drops items whose link is not http(s)", () => {
    expect(parseFeed(RSS).some((i) => i.title === "Bad link")).toBe(false);
  });

  it("reads Atom feeds", () => {
    expect(parseFeed(ATOM)[0]).toMatchObject({ title: "Hydrogen trucks in Kenya", url: "https://example.com/h2", published: "2026-12-17T10:00:00.000Z", summary: "Pilot starts soon", author: "Jane", categories: ["Energy"] });
  });

  it("reads GDELT article lists and keeps the publisher's domain", () => {
    const items = parseGdelt({ articles: [{ url: "https://www.thecitizen.co.tz/a", title: "TPA expands berths", seendate: "20261218T104500Z", domain: "thecitizen.co.tz" }, { title: "no url" }] });
    expect(items).toEqual([{ title: "TPA expands berths", url: "https://www.thecitizen.co.tz/a", published: "2026-12-18T10:45:00.000Z", summary: "", categories: [], author: "thecitizen.co.tz" }]);
    expect(parseGdelt("Please limit requests")).toEqual([]);
  });

  it("decodes entities and strips tags safely", () => {
    expect(decodeEntities("A &amp; B &#x2019; &#8217; &unknown;")).toBe("A & B ’ ’ &unknown;");
    expect(toText("<script>alert(1)</script><b>Bold</b> text")).toBe("Bold text");
    expect(shorten("one two three four five six", 12)).toBe("one two…");
  });
});

describe("classify", () => {
  it("tags Tanzania road news as highly relevant", () => {
    expect(classify("Truck drivers strike at Tunduma border post")).toEqual({ region: "Tanzania", topics: ["Road transport"], relevance: "high" });
  });
  it("uses the source's region when the text names no place", () => {
    expect(classify("New weighbridge rules for trucks", "Tanzania").region).toBe("Tanzania");
  });
  it("finds several topics and keeps distant tech news low", () => {
    const c = classify("Maersk invests in AI to automate container terminals in Rotterdam");
    expect(c.region).toBe("Global");
    expect(c.topics).toEqual(expect.arrayContaining(["Shipping & ports", "Technology & AI", "Business opportunities"]));
    expect(c.relevance).toBe("low");
  });
  it("does not match words inside other words", () => {
    expect(classify("Rainfall in Kenyatta avenue").region).toBe("Global");
    expect(classify("A detailed report").topics).not.toContain("Rail");
  });
  it("a disruption at a global port is medium", () => {
    expect(classify("Strike closes the port of Antwerp").relevance).toBe("medium");
  });
});

import { summarise } from "../intel/weather-summary";

describe("weather summary", () => {
  const step = (time: string, temp: number, wind: number, rain1?: number, rain6?: number, sym = "cloudy") => ({
    time,
    data: {
      instant: { details: { air_temperature: temp, wind_speed: wind } },
      ...(rain1 !== undefined ? { next_1_hours: { summary: { symbol_code: sym }, details: { precipitation_amount: rain1 } } } : {}),
      ...(rain6 !== undefined ? { next_6_hours: { summary: { symbol_code: sym }, details: { precipitation_amount: rain6 } } } : {}),
    },
  });

  it("adds up rain once per hour, in the local day, and flags heavy rain", () => {
    const steps = [
      step("2026-12-18T21:00:00Z", 26, 3, 5, 20, "rain"), // 00:00 local on the 19th
      step("2026-12-18T22:00:00Z", 25, 4, 10, 30, "heavyrain"),
      step("2026-12-18T23:00:00Z", 24, 5, 20, undefined, "heavyrain"),
      step("2026-12-19T06:00:00Z", 31, 13, undefined, 6, "rainshowers_day"), // later: 6-hour block only
    ];
    const { days, flags } = summarise(steps);
    expect(days[0]).toMatchObject({ date: "2026-12-19", tMax: 31, tMin: 24, rainMm: 41, windMax: 13, symbol: "heavyrain" });
    expect(flags).toEqual(["Heavy rain forecast Sat 19 Dec (41 mm)", "Strong wind forecast Sat 19 Dec (13 m/s)"]);
  });

  it("flags thunderstorms and nothing for a dry calm day", () => {
    expect(summarise([step("2026-12-20T09:00:00Z", 30, 2, 0.5, undefined, "rainandthunder")]).flags).toEqual(["Thunderstorms forecast Sun 20 Dec"]);
    expect(summarise([step("2026-12-21T09:00:00Z", 30, 2, 0, undefined, "clearsky_day")]).flags).toEqual([]);
  });
});
