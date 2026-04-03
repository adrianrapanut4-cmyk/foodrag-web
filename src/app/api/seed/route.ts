import { NextRequest, NextResponse } from "next/server";
import index from "@/lib/vector";
import foods from "@/data/foods.json";

export async function POST(request: NextRequest) {
  const { force } = await request.json().catch(() => ({ force: false }));
  try {
    // Check if data already exists
    const info = await index.info();
    if (info.vectorCount > 0 && !force) {
      return NextResponse.json({
        message: `Database already seeded with ${info.vectorCount} items.`,
        count: info.vectorCount,
      });
    }
    // Force re-seed: delete all existing vectors first
    if (force && info.vectorCount > 0) {
      await index.reset();
    }

    // Upsert food data into Upstash Vector
    // Upstash auto-embeds when you pass `data` instead of `vector`
    const vectors = foods.map((food) => {
      const text = [
        `Name: ${food.name}`,
        `Description: ${food.description}`,
        `Region: ${food.region}`,
        `Type: ${food.type}`,
        ...("ingredients" in food
          ? [`Ingredients: ${(food as { ingredients: string[] }).ingredients.join(", ")}`]
          : []),
      ].join("\n");

      return {
        id: food.id,
        data: text,
        metadata: {
          name: food.name,
          region: food.region,
          type: food.type,
        },
      };
    });

    // Upsert in batches of 10
    for (let i = 0; i < vectors.length; i += 10) {
      const batch = vectors.slice(i, i + 10);
      await index.upsert(batch);
    }

    return NextResponse.json({
      message: `Successfully seeded ${foods.length} food items.`,
      count: foods.length,
    });
  } catch (error) {
    console.error("Seed error:", error);
    return NextResponse.json(
      { error: "Failed to seed database", details: String(error) },
      { status: 500 }
    );
  }
}
