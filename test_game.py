"""Local regression checks: no camera, hardware or paid API calls."""
import base64
import io
import unittest
from PIL import Image, ImageDraw
import app as aquarium

class QueueChecks(unittest.TestCase):
    def setUp(self):
        aquarium.MOCK_MODE = True
        aquarium.queued_fish.clear()
        aquarium.active_game = None
        aquarium.pending_scans = 0
        self.client = aquarium.app.test_client()
        image = Image.new('RGB', (160, 100), 'white')
        ImageDraw.Draw(image).ellipse((20, 20, 140, 80), fill='orange')
        stream = io.BytesIO(); image.save(stream, format='PNG')
        self.photo = 'data:image/png;base64,' + base64.b64encode(stream.getvalue()).decode()
    def test_names_and_round_lifecycle(self):
        self.assertEqual(self.client.post('/api/game/activate').status_code,409)
        for _ in range(4):
            self.assertEqual(self.client.post('/api/make-fish',json={'image':self.photo}).status_code,200)
        fish_id = aquarium.queued_fish[0]['id']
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
        for asset in ('game.js','game-rules.js','game.css','shark-glossy.png','reef-glossy.png','jellyfish.png','coin.png','ocean-adventure.wav','heaven.svg','spikeble.js'):
            with self.client.get('/static/'+asset) as response:
                self.assertEqual(response.status_code,200)

if __name__ == '__main__': unittest.main()

