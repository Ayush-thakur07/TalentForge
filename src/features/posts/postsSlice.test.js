import { expect, test } from "@jest/globals";
import postsReducer, { setPosts, updatePost } from "./postsSlice";

test("updates a post in the feed without changing other posts", () => {
  const initialState = postsReducer(undefined, setPosts([
    { id: "first", title: "Before", description: "Old text" },
    { id: "second", title: "Unchanged", description: "Keep me" }
  ]));

  const updatedState = postsReducer(initialState, updatePost({
    id: "first",
    updates: { title: "After", description: "Updated text" }
  }));

  expect(updatedState.items).toEqual([
    { id: "first", title: "After", description: "Updated text" },
    { id: "second", title: "Unchanged", description: "Keep me" }
  ]);
});
