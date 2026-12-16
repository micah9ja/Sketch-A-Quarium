"""Local regression checks: no camera, hardware or paid API calls."""
import base64
import io
import time
import unittest
from threading import Event
from unittest.mock import patch
from PIL import Image, ImageDraw
import app as aquarium

class QueueChecks(unittest.TestCase):
    def setUp(self):
        aquarium.MOCK_MODE = True
        aquarium.queue_slots.clear()
        aquarium.active_game = None
        aquarium.scan_error = ""
        aquarium.leaderboard.clear()
        self.client = aquarium.app.test_client()
        image = Image.new('RGB', (160, 100), 'white')
        ImageDraw.Draw(image).ellipse((20, 20, 140, 80), fill='orange')
        stream = io.BytesIO(); image.save(stream, format='PNG')
        self.photo = 'data:image/png;base64,' + base64.b64encode(stream.getvalue()).decode()
    def test_names_and_round_lifecycle(self):
        self.assertEqual(self.client.post('/api/game/activate').status_code,409)
        for _ in range(4):
            self.assertEqual(self.client.post('/api/make-fish',json={'image':self.photo}).status_code,200)
        fish_id = self.client.get('/api/queue').json['fish'][0]['id']
        url = '/api/queue/' + fish_id
        for bad in (None, 5, 'x'*25, 'bad\nname'):
            self.assertEqual(self.client.patch(url,json={'name':bad}).status_code,400)
        self.assertEqual(self.client.patch(url,json={'name':'  Bubbles 🐟  '}).status_code,200)
        self.assertEqual(self.client.get('/api/queue').json['fish'][0]['name'],'Bubbles 🐟')
        self.assertEqual(self.client.patch('/api/queue/missing',json={'name':'A'}).status_code,404)
        self.assertEqual(self.client.post('/api/make-fish',json={'image':self.photo}).status_code,409)
        first = self.client.post('/api/game/activate').json['game']
        self.assertEqual(first['players'][0]['name'],'Bubbles 🐟')
        self.assertEqual(self.client.post('/api/game/activate').json['game']['id'],first['id'])
        self.assertEqual(self.client.patch(url,json={'name':'Late'}).status_code,409)
        self.assertEqual(self.client.delete(url).status_code,409)
        self.assertEqual(self.client.post('/api/game/new-round').status_code,200)
        self.assertEqual(self.client.get('/api/queue').json['fish'],[])
    def test_assets(self):
        for asset in ('game.js','game-rules.js','game.css','shark-glossy.png','reef-glossy.png','jellyfish.png','coin.png','ocean-adventure.wav','heaven.svg','fish-heaven.js','sea-hawk.svg','leaderboard.js','spikeble.js','fish-hubs.js'):
            with self.client.get('/static/'+asset) as response:
                self.assertEqual(response.status_code,200)

    def test_each_roster_size_can_activate_and_save_results(self):
        for count in range(1, aquarium.QUEUE_SIZE + 1):
            with self.subTest(players=count):
                self.assertFalse(self.client.get('/api/queue').json['ready'])
                for _ in range(count):
                    self.assertEqual(self.client.post('/api/make-fish', json={'image': self.photo}).status_code, 200)
                self.assertTrue(self.client.get('/api/queue').json['ready'])
                game = self.client.post('/api/game/activate').json['game']
                self.assertEqual([p['player'] for p in game['players']], list(range(1, count + 1)))
                results = f"/api/game/{game['id']}/results"
                scores = [100] * count
                for wrong_length in (scores[:-1], scores + [100]):
                    self.assertEqual(self.client.post(results, json={'scores': wrong_length}).status_code, 400)
                self.assertEqual(self.client.post(results, json={'scores': scores}).status_code, 200)
                ranked = self.client.get('/api/leaderboard').json['fish']
                self.assertEqual(len(ranked), sum(range(1, count + 1)))
                self.assertEqual(self.client.post('/api/game/new-round').status_code, 200)

    def test_background_scans_reserve_slots_in_capture_order(self):
        first_started = Event()
        finish_first = Event()
        cutout = aquarium.remove_background
        blank = Image.new('RGB', (160, 100), 'white')

        def delayed_cutout(photo):
            color = photo.getpixel((80, 50))
            if color == (255, 165, 0):
                first_started.set()
                if not finish_first.wait(10):
                    raise RuntimeError('Timed out waiting to finish first scan')
            return cutout(photo)

        def post(photo):
            response = self.client.post('/api/make-fish', json={'image': photo},
                                        headers={'Prefer': 'respond-async'})
            self.assertEqual(response.status_code, 202)
            return response.json

        def await_queue(condition):
            deadline = time.monotonic() + 5
            while time.monotonic() < deadline:
                state = self.client.get('/api/queue').json
                if condition(state):
                    return state
                time.sleep(.01)
            self.fail('Queue did not reach the expected state')

        def photo_url(image):
            stream = io.BytesIO()
            image.save(stream, format='PNG')
            return 'data:image/png;base64,' + base64.b64encode(stream.getvalue()).decode()

        with patch.object(aquarium, 'remove_background', side_effect=delayed_cutout):
            try:
                first = post(self.photo)['slot_ids'][0]
                self.assertTrue(first_started.wait(5))
                second = post(photo_url(blank))['slot_ids'][1]
                state = await_queue(lambda queue: queue['scan_error'])
                self.assertEqual(state['slot_ids'], [first])
                self.assertEqual(state['pending'], 1)
                self.assertIn('No fish found', state['scan_error'])

                ImageDraw.Draw(blank).ellipse((20, 20, 140, 80), fill='blue')
                for _ in range(3):
                    post(photo_url(blank))
                state = await_queue(lambda queue: len(queue['fish']) == 3)
                self.assertEqual(state['pending'], 1)
                order = state['slot_ids']
                self.assertNotIn(second, order)
                self.assertEqual([fish['id'] for fish in state['fish']], order[1:])
                self.assertEqual(self.client.post('/api/game/activate').status_code, 409)
                self.assertEqual(self.client.post('/api/make-fish', json={'image': self.photo}).status_code, 409)
            finally:
                finish_first.set()
                await_queue(lambda queue: queue['pending'] == 0)
        players = self.client.post('/api/game/activate').json['game']['players']
        self.assertEqual([player['id'] for player in players], order)

    def test_leaderboard_keeps_best_scores_across_groups(self):
        with self.client.get('/leaderboard') as response:
            self.assertEqual(response.status_code, 200)
        board = '/api/leaderboard'
        self.assertEqual(self.client.get(board).json['fish'], [])

        def activate_group():
            for _ in range(aquarium.QUEUE_SIZE):
                self.assertEqual(self.client.post('/api/make-fish', json={'image': self.photo}).status_code, 200)
            player_id = self.client.get('/api/queue').json['fish'][0]['id']
            self.client.patch('/api/queue/' + player_id, json={'name': 'Bubbles 🐟'})
            return self.client.post('/api/game/activate').json['game']

        first = activate_group()
        results = f"/api/game/{first['id']}/results"
        self.assertEqual(self.client.get(board).json['fish'], [])
        for bad_scores in ([0], [0, 0, 0, -100], [0, 0, 0, True], [0, 0, 0, 100.5]):
            with self.subTest(bad_scores=bad_scores):
                self.assertEqual(self.client.post(results, json={'scores': bad_scores}).status_code, 400)

        scores = [1800, 600, 600, 0]
        for attempt in (scores, scores, [900, 2300, 0, 0]):
            self.assertEqual(self.client.post(results, json={'scores': attempt}).status_code, 200)
        self.assertEqual(self.client.post('/api/game/new-round').status_code, 200)
        self.assertEqual(self.client.post(results, json={'scores': scores}).status_code, 409)
        self.assertEqual(self.client.get('/api/queue').json['fish'], [])

        second = activate_group()
        self.assertEqual(self.client.post(
            f"/api/game/{second['id']}/results", json={'scores': [1800, 1000, 600, 2900]}
        ).status_code, 200)
        fish = self.client.get(board).json['fish']
        first_ids = [player['id'] for player in first['players']]
        second_ids = [player['id'] for player in second['players']]
        self.assertEqual([entry['id'] for entry in fish], [
            second_ids[3], first_ids[1], first_ids[0], second_ids[0],
            second_ids[1], first_ids[2], second_ids[2], first_ids[3]
        ])
        self.assertEqual([entry['score'] for entry in fish], [2900, 2300, 1800, 1800, 1000, 600, 600, 0])
        self.assertEqual(fish[2]['name'], 'Bubbles 🐟')
        self.assertEqual(fish[1]['name'], 'Fish 2')
        with self.client.get(f'{board}/fish/{first_ids[0]}.png') as response:
            self.assertEqual(response.mimetype, 'image/png')
            self.assertEqual(response.data, base64.b64decode(first['players'][0]['image'].split(',', 1)[1]))
        self.assertEqual(self.client.get(f'{board}/fish/unknown.png').status_code, 404)

if __name__ == '__main__': unittest.main()

