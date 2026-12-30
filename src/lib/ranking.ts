export const rankingQuery = `
    WITH attempts AS (
      SELECT sub, played, rank, CAST(score AS REAL) AS accuracy,
        ROW_NUMBER() OVER (PARTITION BY sub ORDER BY CAST(score AS REAL) DESC, played, id) AS attempt
      FROM records WHERE played >= ? AND played < ?
    ), ranked AS (
      SELECT sub, played, rank, accuracy, RANK() OVER (ORDER BY accuracy DESC) AS place,
        ROW_NUMBER() OVER (ORDER BY accuracy DESC, played, sub) AS rownum,
        COUNT(*) OVER () AS total
      FROM attempts WHERE attempt=1
    )
    SELECT place, rank, played, accuracy, accuracy=100 AS perfect, total, rownum,
      ranked.sub IS ? AS mine,
      COALESCE(names.name, '参拝者 ' || printf('%03d',
        (SELECT MIN(id) FROM records WHERE sub=ranked.sub))) AS name
    FROM ranked LEFT JOIN ranking_names names ON names.sub=ranked.sub
    WHERE rownum<=20 OR accuracy=100 OR ranked.sub=? ORDER BY rownum
  `;
