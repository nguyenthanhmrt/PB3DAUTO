import { describe, expect, it } from 'vitest';
import {
  buildYouTubeEmbedUrl,
  buildYouTubeWatchUrl,
  parseYouTubeInput,
} from '../youtubeHelper';

describe('youtubeHelper', () => {
  it('parses all valid YouTube URL formats and bare 11-char IDs', () => {
    expect(
      parseYouTubeInput('https://www.youtube.com/watch?v=jfKfPfyJRdk'),
    ).toEqual({
      kind: 'video',
      videoId: 'jfKfPfyJRdk',
    });

    expect(parseYouTubeInput('https://youtu.be/4xDzrJKXOOY?t=35')).toEqual({
      kind: 'video',
      videoId: '4xDzrJKXOOY',
    });

    expect(
      parseYouTubeInput('https://www.youtube.com/live/7NOSDKb0HlU?feature=share'),
    ).toEqual({
      kind: 'video',
      videoId: '7NOSDKb0HlU',
    });

    expect(parseYouTubeInput('https://www.youtube.com/shorts/Dx5qFachd3A')).toEqual(
      {
        kind: 'video',
        videoId: 'Dx5qFachd3A',
      },
    );

    expect(parseYouTubeInput('https://www.youtube.com/embed/S_MOd40zlYU')).toEqual(
      {
        kind: 'video',
        videoId: 'S_MOd40zlYU',
      },
    );

    expect(
      parseYouTubeInput('https://music.youtube.com/watch?v=jfKfPfyJRdk&si=abc'),
    ).toEqual({
      kind: 'video',
      videoId: 'jfKfPfyJRdk',
    });

    expect(
      parseYouTubeInput(
        'https://www.youtube.com/playlist?list=PL6NdkXsPL07KN01gH2vucrHCEyyTDVSY4',
      ),
    ).toEqual({
      kind: 'playlist',
      playlistId: 'PL6NdkXsPL07KN01gH2vucrHCEyyTDVSY4',
    });

    expect(
      parseYouTubeInput(
        'https://www.youtube.com/watch?v=jfKfPfyJRdk&list=PL6NdkXsPL07KN01gH2vucrHCEyyTDVSY4',
      ),
    ).toEqual({
      kind: 'video',
      videoId: 'jfKfPfyJRdk',
      playlistId: 'PL6NdkXsPL07KN01gH2vucrHCEyyTDVSY4',
    });

    expect(parseYouTubeInput('jfKfPfyJRdk')).toEqual({
      kind: 'video',
      videoId: 'jfKfPfyJRdk',
    });
  });

  it('rejects invalid, empty, or non-YouTube URLs', () => {
    expect(parseYouTubeInput('')).toBeNull();
    expect(parseYouTubeInput('   ')).toBeNull();
    expect(parseYouTubeInput('https://vimeo.com/123456789')).toBeNull();
    expect(parseYouTubeInput('https://example.com/watch?v=jfKfPfyJRdk')).toBeNull();
    expect(parseYouTubeInput('too-short')).toBeNull();
  });

  it('builds valid embed and watch URLs for videos and playlists', () => {
    const videoUrl = buildYouTubeEmbedUrl(
      { kind: 'video', videoId: 'jfKfPfyJRdk' },
      {
        autoplay: true,
        loop: true,
        muted: true,
        origin: 'http://localhost:5174',
      },
    );
    expect(videoUrl).toContain('https://www.youtube.com/embed/jfKfPfyJRdk?');
    expect(videoUrl).toContain('enablejsapi=1');
    expect(videoUrl).toContain('autoplay=1');
    expect(videoUrl).toContain('mute=1');
    expect(videoUrl).toContain('loop=1');
    expect(videoUrl).toContain('playlist=jfKfPfyJRdk');
    expect(videoUrl).toContain('origin=http%3A%2F%2Flocalhost%3A5174');

    const playlistUrl = buildYouTubeEmbedUrl(
      { kind: 'playlist', playlistId: 'PL6NdkXsPL07KN01gH2vucrHCEyyTDVSY4' },
      { autoplay: true, loop: true },
    );
    expect(playlistUrl).toContain('https://www.youtube.com/embed/videoseries?');
    expect(playlistUrl).toContain('listType=playlist');
    expect(playlistUrl).toContain('list=PL6NdkXsPL07KN01gH2vucrHCEyyTDVSY4');

    expect(buildYouTubeWatchUrl({ kind: 'video', videoId: 'jfKfPfyJRdk' })).toBe(
      'https://www.youtube.com/watch?v=jfKfPfyJRdk',
    );
  });
});
