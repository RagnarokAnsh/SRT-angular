import { FRAMEWORK } from './framework';
import { activityVideos } from './media';

describe('activityVideos', () => {
  it('gives every competency of the framework its own videos', () => {
    for (const slug of FRAMEWORK.flatMap((domain) => domain.competencies)) {
      expect(activityVideos(slug).length, slug).toBeGreaterThan(0);
    }
  });

  it('pairs each video with its poster', () => {
    expect(activityVideos('fine-motor-development')).toEqual([
      {
        src: 'assets/videos/SRC%20Videos/fine-motor/Video5.mp4',
        poster: 'assets/videos/SRC%20Videos/fine-motor/Video5-poster.webp',
      },
      {
        src: 'assets/videos/SRC%20Videos/fine-motor/Video8.mp4',
        poster: 'assets/videos/SRC%20Videos/fine-motor/Video8-poster.webp',
      },
    ]);
  });

  it('has none for a competency the app does not know', () => {
    expect(activityVideos('something-new')).toEqual([]);
  });
});
